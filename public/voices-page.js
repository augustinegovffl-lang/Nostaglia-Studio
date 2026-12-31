// The window behind "Voices": connect somebody's own ElevenLabs account, and hear and change the voice of each kind of video.
//   now             the state from /api/voices
//   save(change)    keeps { key } or { kind, voice } and gives the new state
//   listen(what)    has a voice say a line, { id, line, lively }, and gives { url, ...state }
//   connects        somebody came here for one thing, to connect their account, because their film needs a voice: then nothing else stands here, and it closes by itself
import { el } from './dom.js';

const number = (n) => Math.max(0, Math.round(n)).toLocaleString('en-US');
export const day = (date) => new Date(date).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
// A moment of silence. Safari only lets a player start later when it has already played something at the click.
const SILENCE = `data:audio/wav;base64,${btoa(`RIFF\xb4\x01\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00\x40\x1f\x00\x00\x40\x1f\x00\x00\x01\x00\x08\x00data\x90\x01\x00\x00${'\x80'.repeat(400)}`)}`;
// Letters a second, measured on the finished stories with the directions for the voice. In the town somebody talks all the time.
export const creditsFor = (seconds, town = false) => Math.round((seconds * (town ? 24.2 : 15.5)) / 50) * 50;
export const creditsLeft = ({ credits }) => credits && `${number(credits.left)} ${credits.all ? `of your ${number(credits.all)} ` : ''}credits are left${credits.resets && new Date(credits.resets) > new Date() ? ` until ${day(credits.resets)}` : ''}.`;

export function voicesWindow(box, { now, save, listen, connects = false }) {
  let state = now;
  const only = connects && !now.ready && !now.onlyHere;
  const said = el('p', { role: 'status', class: 'hint' });
  const player = el('audio', { hidden: true });
  const tell = (text, bad = false) => { said.className = bad ? 'warn' : 'hint'; said.textContent = text; };
  const act = (work, done) => async () => {
    tell('One moment');
    try {
      state = await work();
      if (only && state.ready) { box.close(); return; }
      fill();
      tell(done());
    } catch (err) {
      tell(err.message, true);
    }
  };

  // Without ElevenLabs the row is about the free voice that steps in.
  function row(kind) {
    const free = !state.ready || state.onlyHere;
    const [choices, now] = free ? [kind.frees, kind.free] : [kind.choices, kind.now];
    const speaks = () => choices.find((v) => v.id === now) ?? choices[0];
    const choose = el('select', {
      'aria-label': `The voice for ${kind.name}`,
      onchange: (e) => act(() => save({ kind: kind.id, voice: e.target.value }), () => `Your next ${kind.name} videos will have this voice. Videos you already have keep theirs.`)(),
    }, choices.map((v) => el('option', { value: v.id, textContent: v.like ? `${v.name}, ${v.like}` : v.name, selected: v.id === now })));
    const hear = el('button', { type: 'button', textContent: 'Listen', 'aria-label': `Listen to the voice for ${kind.name}`, onclick: async () => {
      const { id, name: whole } = speaks();
      const [name] = whole.split(',');
      hear.disabled = true;
      tell(`${name} is getting ready`);
      player.src = SILENCE;
      player.play().catch(() => {});
      try {
        const { url, ...next } = await listen({ id, line: kind.line, kind: kind.id });
        state = next;
        player.src = url;
        await player.play();
        tell(`${name}: “${kind.line}” ${(!free && creditsLeft(state)) || ''}`);
      } catch (err) {
        tell(err.name === 'NotAllowedError' ? 'Press Listen once more.' : err.message, true);
      }
      hear.disabled = false;
    } });
    return el('div', { class: 'voice-row' }, [el('strong', { textContent: kind.name }), choose, hear]);
  }

  function fill() {
    const key = el('input', { type: 'password', autocomplete: 'off', spellcheck: false, placeholder: 'sk_', autofocus: true });
    const connect = el('button', { type: 'button', class: 'primary', textContent: 'Connect', onclick: act(() => save({ key: key.value }), () => 'Connected. Press Listen to hear each voice.') });
    key.addEventListener('keydown', (e) => { if (e.key === 'Enter') connect.click(); });
    const usable = state.ready && !state.onlyHere;
    box.replaceChildren(
      el('div', { class: 'between' }, [el('h2', { textContent: only ? 'Connect ElevenLabs' : 'Voices' }), el('button', { type: 'button', class: 'quiet', textContent: 'Close', onclick: () => box.close() })]),
      ...(state.onlyHere ? [el('p', { class: 'warn', textContent: 'A free voice speaks in your videos, because "Only on this Mac" is switched on at the top. Switch it off to use the voices of ElevenLabs.' })] : []),
      ...(!state.ready ? [
        el('p', { textContent: only ? 'Connect your account once. Then this window closes, and you go on with your film.' : 'Every kind of video has its own voice from ElevenLabs. Connect your account once to use them.' }),
        el('ol', { class: 'steps' }, [
          el('li', {}, [el('a', { href: 'https://elevenlabs.io/app/developers/api-keys', target: '_blank', rel: 'noreferrer', textContent: 'Open the page with your keys at ElevenLabs' }), ' and press "Create Key" there.']),
          el('li', { textContent: 'A new key may do nothing at first. Set these three, and leave everything else as it is: Text to Speech to "Access", Voices to "Read", and User to "Access".' }),
          el('li', { textContent: 'Press "Create Key" again and copy the key right away, because ElevenLabs shows it only once.' }),
        ]),
        el('label', {}, ['Paste your ElevenLabs key', key]),
        el('div', { class: 'row' }, [connect]),
      ] : []),
      ...(usable ? [
        el('p', { textContent: ['The app picks the voice by itself. Change one here if you like another better.', creditsLeft(state), `A 70 second video takes about ${number(creditsFor(70))}, and one of In This Town about ${number(creditsFor(70, true))}, because somebody talks all the time.`].filter(Boolean).join(' ') }),
        el('div', { class: 'voice-rows' }, state.kinds.map(row)),
        ...(state.sean ? [] : [el('p', { class: 'warn', textContent: 'Sean, your voice for gaming videos, was not found. On the ElevenLabs website, open Voices, find "Sean - Expressive and Conversational" and add it to My Voices. Then remove the key here and paste it again.' })]),
      ] : []),
      ...(!usable && !only && state.kinds[0].frees.length ? [
        el('p', { textContent: `${state.ready ? 'These' : 'Until then these'} free voices speak. They can't act like the others, but you can choose the ones you like best.` }),
        said, // beside the buttons, because the window is too long to see its end
        el('div', { class: 'voice-rows' }, state.kinds.map(row)),
      ] : [said]),
      player,
      el('p', { class: 'hint', textContent: `The voices only use credits that are already in your plan, and stop before they run out.${usable ? ' Listening takes about 70 credits the first time, and nothing after that.' : ''} The key stays on this Mac. Only the lines are sent to ElevenLabs, never your pictures or videos.` }),
      ...(state.ready ? [el('div', { class: 'row' }, [
        ...(usable ? [el('button', { type: 'button', class: 'quiet', textContent: 'Look for voices I added on the website', onclick: act(() => save({ refresh: true }), () => 'Done. Voices you added yourself are at the end of each list.') })] : []),
        el('button', { type: 'button', class: 'danger', textContent: 'Remove the key from this Mac', onclick: act(() => save({ key: '' }), () => 'The key is gone.') }),
      ])] : []),
    );
  }
  fill();
  box.addEventListener('close', () => player.pause(), { once: true });
  box.showModal();
}
