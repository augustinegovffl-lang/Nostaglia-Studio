// Videos with somebody's own characters, in the window of the Autopilot: in which way they are brought to life, and who of them plays. The same choices stand
// in the settings, for every video that the app starts by itself, and below "Make one now", for that one video.
import { el } from './dom.js';
import { button, hint, upper } from './pilot-parts.js';

const from = (p) => (p.game ? `out of ${p.game}` : p.person ? 'a real person' : '');
const chips = (label, list) => el('div', { class: 'row', role: 'radiogroup', 'aria-label': label }, list);
const chip = (text, on, press, more = {}) => button(text, press, { class: 'chip', 'aria-pressed': String(on), ...more });
// Said once, and it counts for everything. The video AI never animates a real person.
const madeUp = (s, set) => el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: s.madeUp, onchange: (e) => set({ madeUp: e.target.checked }) }),
  el('span', {}, ['None of my characters is a real person', el('small', { textContent: 'The video AI never animates a real person, so without this tick it films none of your files.' })])]);

// own: { ways: [{ id, name, about, why }], players: [{ id, name, game, person, plays, stares, why }] }, see describeAutopilot. set(change): changes the settings.
export function ownSettings({ ways, players }, s, set) {
  const now = ways.find((w) => w.id === s.way);
  const stare = s.way === 'ai' ? [] : players.filter((p) => p.stares && p.plays && !p.why[s.way]);
  const play = (p, on) => set({ who: players.filter((x) => (x.id === p.id ? on : x.plays)).map((x) => x.id) });
  return el('fieldset', {}, [
    el('legend', { textContent: 'My own characters' }),
    ...ways.map((w) => el('label', { class: 'tick' }, [el('input', { type: 'radio', name: 'own-way', checked: w.id === s.way, onchange: () => set({ way: w.id }) }), el('span', {}, [w.name, el('small', { textContent: w.about })])])),
    s.way === 'hybrid' ? madeUp(s, set) : null,
    players.length ? el('p', { class: 'hint', textContent: 'Who may play in a video that starts by itself:' }) : null,
    ...players.map((p) => {
      const why = p.why[s.way];
      return el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: p.plays && !why, disabled: !!why, onchange: (e) => play(p, e.target.checked) }), el('span', {}, [p.name, why || from(p) ? el('small', { textContent: why || upper(from(p)) }) : null].filter(Boolean))]);
    }),
    stare.length ? hint(`${stare.length > 1 ? 'Some of them are flat pictures that' : `${stare[0].name} is a flat picture that`} can't look at you yet. Press "Make its eyes move" in your library, and click once on each pupil.`) : null,
    // What only one of them lacks is said there already.
    now.why && !(s.way === 'hybrid' && !s.madeUp) && !players.some((p) => p.why[s.way] === now.why) ? hint(now.why) : null,
  ].filter(Boolean));
}

// For one video. way, star: what is chosen. choose({ way, star }): something else is. Gives what stands above the idea.
export function ownChoice({ ways, players }, s, { way, star }, choose, set) {
  const now = ways.find((w) => w.id === way);
  const can = players.filter((p) => !p.why[way]);
  const tick = way === 'hybrid' && !s.madeUp;
  return [
    chips('How your characters are brought to life', ways.map((w) => chip(w.name, w.id === way, () => choose({ way: w.id, star: null })))),
    hint(now.about),
    can.length > 1 ? chips('Who plays', [chip('Whoever fits', !star, () => choose({ way, star: null })), ...can.map((p) => chip(p.name, p.id === star, () => choose({ way, star: p.id })))]) : null,
    tick ? madeUp(s, set) : null,
    !tick && now.why && !star ? el('p', { class: 'warn', textContent: now.why }) : null,
  ].filter(Boolean);
}
// Whether it can be made as it is chosen, and what happens then.
export const ownWhy = ({ ways }, s, { way, star }) => (way === 'hybrid' && !s.madeUp) || (!star && !!ways.find((w) => w.id === way).why);
export const ownWords = { manual: 'It is put together from your files, drawn and checked by itself.', hybrid: 'It is put together from your files, filmed by the video AI, checked and repaired by itself.', ai: 'It is written, painted, filmed, checked and repaired by itself.' };
export const OWN_IDEA = { manual: 'What happens? For example "walks up to me". Or leave it empty', hybrid: 'What happens? For example "walks up to me". Or leave it empty', ai: 'What happens? Or leave it empty, and the app thinks something up' };
