// The page's parts for the production modes: choosing one, its settings, saving them, and what is added to a video.
import { el, pick } from './dom.js';
import { wayOf, waysTable } from './ways-page.js';

const TALK = [['voice', 'Somebody speaks'], ['text', 'Only words on screen'], ['none', 'No words at all']];
const MOVEMENT = [['all', 'Every shot moves (slowest)'], ['few', 'A few shots move'], ['none', 'Only zooms (fastest)']];
const PACE = [['calm', 'Calm: shots play to their end'], ['quick', 'Quick: cuts follow the voice']];
const VIEW = [['yes', 'Through your own eyes'], ['no', 'Watching the scene']];
const PITCHES = [[1, 'Normal'], [1.15, 'A bit higher'], [1.3, 'High'], [1.4, 'Higher'], [1.5, 'Squeaky'], [1.75, 'Very squeaky']];

const talkOf = ({ voice, captions }) => (voice ? 'voice' : captions ? 'text' : 'none');
const lookName = (looks, id) => looks.find((l) => l.id === id)?.label || '';
export const setupInShort = ({ setup, options }, looks) => [
  `about ${setup.seconds} seconds`, lookName(looks, options.look).toLowerCase(),
  options.firstPerson ? 'through your own eyes' : null, options.narrator ? 'with an emotional narrator' : { voice: 'a narrator', text: 'words on screen', none: 'no words' }[talkOf(options)],
].filter(Boolean).join(', ');

// ---------- Choosing a mode ----------
export function modeCards(box, modes, chosen, use) {
  box.replaceChildren(...modes.map((m) => el('label', { class: m.own ? 'own-mode' : '' }, [
    el('input', { type: 'radio', name: 'mode', value: m.id, checked: m.id === chosen, onchange: () => use(m.id) }),
    el('span', {}, [el('strong', { textContent: m.name }), ` ${m.line}`]),
  ])));
}

// ---------- The settings of a mode or a video ----------
// The voices in groups by where they come from, for pick(). The ones that act come first.
export function voiceGroups(voices) {
  const groups = {};
  for (const v of voices) (groups[v.from ?? ''] ??= []).push([v.name, v.label]);
  return groups;
}
export const actsByItself = (voice) => String(voice).startsWith('eleven:');

// settings: { setup, options }, changed in place. lights: only for videos told without words, see nostalgia.js. looks and voices: what can be chosen.
// fitting: the voice for this kind of video. star: the story is about somebody's picture.
export function setupPanel(box, { settings, looks, lights = [], voices, fitting, star = false, changed }) {
  const { setup, options } = settings;
  const redo = () => { changed(); fill(); };
  const note = (key, placeholder, label = 'In your own words') => el('label', {}, [label, el('textarea', {
    value: setup[key] || '', rows: 2, maxLength: 500, placeholder, oninput: (e) => { setup[key] = e.target.value; changed(); },
  })]);
  const part = (name, ...children) => el('section', { class: 'part' }, [el('h3', { textContent: name }), ...children]);
  const set = (key, cast = (v) => v) => (v) => { options[key] = cast(v); changed(); };
  function talk(how) {
    if (how === 'voice') options.voice = fitting || voices.find((v) => v.name)?.name || '';
    else options.voice = '';
    options.captions = how !== 'none';
    redo();
  }
  function fill() {
    const how = talkOf(options);
    const length = el('strong', { textContent: `${setup.seconds} seconds` });
    box.replaceChildren(
      part('Characters', note('characters', 'Who is in it, and what they look like')),
      part('Animation style', ...(lights.length ? [pick('Light', { '': lights.map((l) => [l.id, l.label]) }, options.light, set('light'))] : [pick('Look', { '': looks.map((l) => [l.id, l.label]) }, options.look, set('look'))]), pick('Movement', { '': MOVEMENT }, options.movement, set('movement')), note('animation', 'Anything special about the style or the light')),
      part('Places', note('places', 'Where it happens, the weather, the time of day'), el('label', {}, ['Year, if it matters', el('input', { type: 'number', min: 1900, max: 2030, value: options.year ?? '', onchange: (e) => set('year')(e.target.value || null) })])),
      part('Camera', ...(star || lights.length ? [] : [pick('Seen', { '': VIEW }, options.firstPerson ? 'yes' : 'no', set('firstPerson', (v) => v === 'yes'))]), note('camera', 'How the camera moves')),
      part('Storytelling', note('story', 'How the story goes, and how it ends')),
      part('Length', el('label', {}, [el('span', { class: 'between' }, ['How long', length]), el('input', {
        type: 'range', min: 5, max: 90, step: 5, value: setup.seconds,
        oninput: (e) => { length.textContent = `${e.target.value} seconds`; }, onchange: (e) => { setup.seconds = Number(e.target.value); changed(); },
      })])),
      ...(lights.length ? [part('Narrator', el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: options.narrator === true, onchange: (e) => { options.narrator = e.target.checked; redo(); } }), 'The grown-up player talks to the hero']),
        ...(options.narrator ? [note('narration', 'How he should sound, or something he has to say')] : []))] : [part('Narration', pick('Words', { '': voices.some((v) => v.name) ? TALK : TALK.slice(1) }, how, talk),
        ...(how === 'voice' ? [pick('Voice', voiceGroups(voices), options.voice, (v) => { set('voice')(v); fill(); }), ...(actsByItself(options.voice) ? [] : [pick('How high the voice is', { '': PITCHES }, options.pitch ?? 1, set('pitch', Number))])] : []),
        ...(how === 'none' ? [] : [note('narration', 'How it should sound')]))]),
      part('Editing', pick('Pace', { '': PACE }, options.pace ?? (star ? 'quick' : 'calm'), set('pace')),
        ...(how === 'voice' ? [el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: options.captions !== false, onchange: (e) => set('captions')(e.target.checked) }), 'Show the words on screen'])] : [])),
    );
  }
  fill();
}

// A name for the settings, and whether they become a mode of their own.
export function saveBox(save, { category = false, label = 'Save these settings under a name' } = {}) {
  const name = el('input', { maxLength: 40, placeholder: 'For example: Rainy arcade', 'aria-label': 'Name' });
  const own = el('input', { type: 'checkbox', checked: category });
  const done = el('span', { class: 'hint', role: 'status' });
  const button = el('button', { type: 'button', textContent: 'Save', onclick: async () => {
    if (!name.value.trim()) return name.focus();
    button.disabled = true;
    try {
      await save({ name: name.value, category: own.checked });
      done.textContent = own.checked ? `Saved. ${name.value} is now next to the other modes when you press New video.` : `Saved. Choose ${name.value} under "Start from" next time.`;
      name.value = '';
    } catch (err) {
      done.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  } });
  // Return would send the whole form.
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); button.click(); } });
  return el('details', { class: 'save-box' }, [
    el('summary', { textContent: label }),
    el('div', { class: 'row change' }, [name, button]),
    el('label', { class: 'tick' }, [own, 'Also show it as its own mode']),
    done,
  ]);
}

// ---------- Pictures, videos and characters of one video ----------
const ADD = [['character', 'Add a character, a vehicle or a thing', 'image/*'], ['image', 'Add a picture for the style', 'image/*'], ['video', 'Add a video for the style', 'video/*,.mov,.mp4,.m4v']];
const minutes = (s) => (s < 90 ? `${Math.round(s)} seconds` : `${(s / 60).toFixed(1)} minutes`);
const aboutVideo = ({ seconds, cuts }) => `${minutes(seconds)}, ${cuts ? `about ${cuts} cut${cuts > 1 ? 's' : ''}, so a new shot every ${Math.round((seconds / (cuts + 1)) * 10) / 10} seconds` : 'no cuts found'}.`;

// list(): [{ id, kind, name, description, url, stills, use, person }]. add({ kind, name, description, file }), change(id, what) and remove(id)
// keep it. A picture that isn't sent yet has no stills and can't set the style until the video exists.
// own(id, file): somebody's own picture of a character or a place that the story brought along.
// way(id, { way, words } or { sort }): how a picture is used, see ways-page.js. kinds(): what waysTable needs, for all of one kind at once.
// library(): everybody and everything in the library. forOthers(id): keeps what was drawn for this video in the library, for every other one.
export function assetBox(box, { list, add, change, remove, own, pickFile, way, kinds, library, forOthers }) {
  let busy = '';
  let failed = '';
  const act = (what, fn) => async (...args) => {
    busy = what;
    failed = '';
    fill();
    try {
      await fn(...args);
    } catch (err) {
      failed = err.message;
    }
    busy = '';
    fill();
  };
  function character() {
    const name = el('input', { maxLength: 60, placeholder: 'Rex' });
    const description = el('textarea', { maxLength: 300, rows: 2, placeholder: 'A small red dragon with a torn left ear, always hungry' });
    let file = null;
    const choose = el('button', { type: 'button', textContent: 'Choose the picture', onclick: () => pickFile('image/*', (f) => { file = f; choose.textContent = f.name; }) });
    const form = el('div', { class: 'person' }, [
      el('label', {}, ['Name', name]), el('label', {}, ['What it looks like, and how it behaves', description]),
      el('div', { class: 'row' }, [choose, el('button', { type: 'button', class: 'primary', textContent: 'Add it', onclick: () => {
        if (!name.value.trim()) return name.focus();
        act('Adding it', add)({ kind: 'character', name: name.value.trim(), description: description.value.trim(), file });
      } })]),
      el('p', { class: 'hint', textContent: 'The picture is optional. With one, you choose how it is used, and nothing is drawn from it before that. A photo of a real person is never copied as it is.' }),
    ]);
    box.append(form);
    name.focus();
  }
  // Whoever is in the library already, with their pictures and the words about them.
  async function shelf() {
    const all = (await library()).filter((p) => p.pictures.length && p.type !== 'style');
    fill();
    box.append(el('div', { class: 'person' }, all.length ? [
      el('p', { class: 'hint', textContent: 'This video gets its own copy, so nothing changes in your library.' }),
      el('div', { class: 'from-library' }, all.map((p) => el('button', { type: 'button', onclick: () => act('Adding it', add)({ kind: p.type === 'place' ? 'place' : 'character', sort: p.type, name: p.name, description: p.words ?? p.description, from: p.id, url: p.pictures[0].url }) },
        [el('img', { src: p.pictures[0].url, alt: '', loading: 'lazy' }), el('span', { textContent: p.name })]))),
    ] : [el('p', { class: 'hint', textContent: 'Your library is empty. You fill it in Cinematic Gaming Nostalgia or in the scene editor, or here with "Keep it for other videos" at a picture that was drawn for you.' })]));
  }
  const kept = new Set();
  const keeper = (a) => (forOthers && a.drawn && a.made && !a.made.asks ? [el('button', { type: 'button', textContent: kept.has(a.made.file) ? 'It is in your library' : 'Keep it for other videos', disabled: !!busy || kept.has(a.made.file), title: 'Puts this picture into your library, so that other videos can use the very same one', onclick: act('Keeping it', async () => { await forOthers(a.id); kept.add(a.made.file); }) })] : []);
  const styleTick = (a, file, label) => el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: a.use === file, onchange: (e) => act('Changing it', change)(a.id, { use: e.target.checked ? file : false }) }), label]);
  const card = (a) => el('div', { class: 'asset' }, [
    a.kind === 'video' && a.url ? el('video', { src: a.url, controls: true, muted: true, playsInline: true, preload: 'metadata' }) : a.url ? el('img', { src: a.url, alt: a.name }) : el('div', { class: 'blank', textContent: a.name.slice(0, 1).toUpperCase() }),
    el('div', {}, [
      el('div', { class: 'between' }, [el('strong', { textContent: a.name }), el('button', { type: 'button', class: 'quiet', textContent: 'Remove', onclick: () => act('Removing it', remove)(a.id) })]),
      a.kind === 'character' ? el('p', { class: 'hint', textContent: [a.description && a.description.replace(/[.!]*$/, '.'), `In every shot whose picture description says "${a.name}".`].filter(Boolean).join(' ') }) : null,
      way && a.url && ['character', 'place'].includes(a.kind) ? wayOf(a, (what) => act('Changing it', way)(a.id, what), { off: !!busy }) : null,
      ...(a.drawn && a.madeUrl ? [el('div', { class: 'row drawn-from' }, [el('img', { src: a.madeUrl, alt: `${a.name}, as the app has drawn it` }), el('span', { class: 'hint', textContent: a.made.asks ? 'Drawn from your picture. It waits for your yes above.' : 'Drawn from your picture. The scenes copy this one.' }), ...keeper(a)])] : []),
      a.kind === 'image' && a.file ? styleTick(a, a.file, 'Copy the style, light and colours') : null,
      a.kind === 'video' && a.stills ? el('p', { class: 'hint', textContent: aboutVideo(a) }) : null,
      a.stills ? el('div', { class: 'stills' }, a.stills.map((s, i) => el('div', {}, [el('img', { src: s.url, alt: `Moment ${i + 1}` }), styleTick(a, s.file, 'Copy style')]))) : null,
      !a.file && a.kind !== 'character' ? el('p', { class: 'hint', textContent: a.kind === 'image' ? 'The first picture you add sets the style, light and colours. You can change that later.' : 'You can copy the style of four moments from it once the video is started.' }) : null,
    ]),
  ]);
  // Who and where the story is about. The app described them itself.
  const told = (a) => el('div', { class: 'asset' }, [
    a.url ? el('img', { src: a.url, alt: a.name }) : el('div', { class: 'blank', textContent: a.name.replace(/^(the|a|an) /i, '').slice(0, 1).toUpperCase() }),
    el('div', {}, [
      el('strong', { textContent: a.name }),
      el('textarea', { rows: 3, maxLength: 300, value: a.description, disabled: !!busy, 'aria-label': `What ${a.name} looks like`, onchange: (e) => act('Changing it', change)(a.id, { description: e.target.value }) }),
      el('div', { class: 'row' }, [
        el('button', { type: 'button', textContent: 'Use my own picture', 'aria-label': `Use my own picture of ${a.name}`, disabled: !!busy, onclick: () => pickFile('image/*', (file) => act('Adding your picture', own)(a.id, file)) }),
        el('span', { class: 'hint', textContent: a.url ? 'Every scene copies this picture.' : a.drawn === false ? 'So many of them are painted in every scene from these words.' : 'The app draws this one first, and every scene copies it.' }),
        ...keeper(a),
      ]),
    ]),
  ]);
  function fill() {
    const all = list();
    const story = all.filter((a) => a.written);
    box.replaceChildren(
      ...(story.length ? [el('p', { class: 'hint', textContent: 'From your story. Change the words when somebody or a place should look different.' }), el('div', { class: 'assets' }, story.map(told))] : []),
      el('div', { class: 'assets' }, all.filter((a) => !a.written).map(card)),
      el('div', { class: 'row' }, ADD.map(([kind, label, accept]) => el('button', {
        type: 'button', textContent: label, disabled: !!busy,
        onclick: () => (kind === 'character' ? (fill(), character()) : pickFile(accept, (file) => act(kind === 'video' ? 'Looking at the video' : 'Adding the picture', add)({ kind, name: file.name.replace(/\.\w+$/, ''), file }))),
      })).concat(library ? [el('button', { type: 'button', textContent: 'Take one from your library', disabled: !!busy, onclick: () => shelf().catch((err) => { failed = err.message; fill(); }) })] : [])),
      ...(kinds && !busy ? [el('details', { class: 'pieces' }, [el('summary', { textContent: 'How your pictures are used' }), waysTable(kinds())])] : []),
      el('p', { class: failed ? 'warn' : 'hint', role: 'status', textContent: busy || failed || 'They are only used in this video. Use what you made yourself or are allowed to use.' }),
    );
  }
  fill();
  return fill;
}
