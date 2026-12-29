// The page's parts for the film look: the settings of an episode, the lists to change a shot by hand, and what kind of story it is.
import { el, pick } from './dom.js';
import { CLOSENESS, CROWD, DOES, FEELS, HOLDS, LIGHT, MOMENT, PLACE, WHO } from './film/choices.js';

// ---------- Episode settings ----------
const span = ({ least, most }) => (least === most ? `${least}` : `${least} to ${most}`);
export const inShort = ({ length, words, shots, jokes }) => `about ${length.ideal} seconds, ${span(words)} words, ${span(shots)} camera shots, ${span(jokes)} funny moments`;

const PITCHES = [[1, 'Normal'], [1.15, 'A bit higher'], [1.3, 'High'], [1.4, 'Higher'], [1.5, 'Squeaky'], [1.75, 'Very squeaky']];

function slider(label, { value, least, most, step }, name, use) {
  const shown = el('strong', { textContent: name(value) });
  return el('label', {}, [el('span', { class: 'between' }, [label, shown]), el('input', {
    type: 'range', min: least, max: most, step, value, oninput: (e) => { shown.textContent = name(Number(e.target.value)); }, onchange: (e) => use(Number(e.target.value)),
  })]);
}
function range(label, value, limits, use) {
  const box = (key) => el('input', { type: 'number', min: limits[0], max: limits[1], value: value[key], 'aria-label': `${label}, ${key === 'least' ? 'at least' : 'at most'}`, onchange: (e) => use({ [key]: e.target.value }) });
  return el('div', { class: 'range' }, [el('span', { textContent: label }), el('div', {}, [box('least'), 'to', box('most')])]);
}

// box: where it goes. save(change) keeps it and gives the new settings back.
export function settingsPanel(box, { settings, standard, hint, save }) {
  const set = async (change) => {
    settings = await save(change);
    fill();
  };
  function fill() {
    const { length, words, shots, jokes, narrator, picture, captions } = settings;
    const usual = JSON.stringify(settings) === JSON.stringify(standard);
    box.replaceChildren(
      el('div', { class: 'fields' }, [
        slider('How long', { value: length.ideal, least: 15, most: 120, step: 5 }, (v) => `${v} seconds`, (v) => set({ length: { ideal: v } })),
        slider('Narrator speed', { value: narrator.wordsAMinute, least: 150, most: 240, step: 5 }, (v) => `${v} words/min`, (v) => set({ narrator: { wordsAMinute: v } })),
        range('Words in the story', words, [20, 450], (v) => set({ words: v })),
        range('Camera shots', shots, [3, 60], (v) => set({ shots: v })),
        range('Funny moments', jokes, [1, 15], (v) => set({ jokes: v })),
        pick('How high a free voice is', { '': PITCHES }, narrator.pitch, (v) => set({ narrator: { pitch: Number(v) } })),
        pick('Words on the screen at a time', { '': [[1, 'One'], [2, 'Up to 2'], [3, 'Up to 3'], [4, 'Up to 4'], [5, 'Up to 5']] }, captions.most, (v) => set({ captions: { most: Number(v) } })),
        pick('Pictures a second', { '': [[30, '30'], [60, '60 (smoother, takes twice as long)']] }, picture.fps, (v) => set({ picture: { fps: Number(v) } })),
      ]),
      el('p', { class: 'hint', textContent: hint }),
      ...(usual ? [] : [el('div', { class: 'row' }, [el('button', { type: 'button', textContent: 'Back to the standard', onclick: () => set({ standard: true }) })])]),
    );
  }
  fill();
}

// ---------- One line of the story ----------
const plain = (list) => Object.entries(list).map(([id, name]) => [id, Array.isArray(name) ? name[0] : name]);
const places = (inside) => Object.entries(PLACE).filter(([, p]) => p[1] === inside).map(([id, p]) => [id, p[2]]);
const LISTS = {
  place: ['Where', { Outside: places(false), Inside: places(true) }],
  light: ['Light', { '': plain(LIGHT) }],
  who: ['Who', { '': plain(WHO) }],
  do: ['What they do', { '': plain(DOES) }],
  feel: ['Face', { '': plain(FEELS) }],
  hold: ['In their hand', { '': plain(HOLDS) }],
  camera: ['How close', { '': plain(CLOSENESS) }],
  crowd: ['People around them', { '': plain(CROWD) }],
  moment: ['Big moment', { '': plain(MOMENT) }],
};

// Lists to change a shot. What isn't chosen stays the director's decision. decided: { place: 'street', ... } from the server.
// The box has a show(decided) for when the director changed their mind. extra: another button for the same row.
export function shotChoices(scene, changed, extra) {
  const box = el('div');
  let last = '';
  let before = {};
  const set = (key, value) => {
    const notes = { ...scene.notes, [key]: value };
    if (value === '') delete notes[key];
    scene.notes = Object.keys(notes).length ? notes : null;
    changed();
    box.show(before, true);
  };
  box.show = (decided = before, always = false) => {
    before = decided;
    const now = JSON.stringify([decided, scene.notes]);
    if (now === last && !always) return;
    last = now;
    const { again = 0, ...notes } = scene.notes || {};
    box.replaceChildren(
      el('div', { class: 'fields' }, Object.entries(LISTS).map(([key, [label, groups]]) => {
        const all = Object.values(groups).flat();
        const own = notes[key] === undefined && all.find(([id]) => id === decided[key])?.[1];
        return pick(label, { '': [['', own ? `Director: ${own}` : 'The director decides'], ...(groups[''] || [])], ...Object.fromEntries(Object.entries(groups).filter(([name]) => name)) }, notes[key], (v) => set(key, v));
      })),
      el('p', { class: 'hint', textContent: 'Where and the light also count for the lines after this one, until the story goes somewhere else.' }),
      el('div', { class: 'row' }, [
        el('button', { textContent: 'Film it another way', onclick: () => set('again', again + 1) }),
        extra,
        ...(scene.notes ? [el('button', { class: 'quiet', textContent: 'Let the director decide everything', onclick: () => { scene.notes = null; changed(); box.show(before, true); } })] : []),
      ]),
    );
  };
  box.show({});
  return box;
}

// ---------- The whole story ----------
export function aboutStory(film) {
  if (!film) return [];
  const { words, seconds, shots, jokes, recorded, remarks } = film;
  return [
    el('p', { class: 'hint', textContent: `${words} words, ${recorded ? '' : 'about '}${seconds} seconds, ${shots} camera shots, ${jokes} funny moments.` }),
    ...remarks.map((text) => el('p', { class: 'hint tip', textContent: text })),
  ];
}
