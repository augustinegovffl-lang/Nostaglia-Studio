// When somebody has watched their finished film, and something in it isn't right. They stop it there and press one button. The app knows which scene that is, and offers what it can
// change in it by itself, one press each. Everything else they write down, and copy it for Claude together with the moment that it is about, see src/autopilot/notes.js. Only for a
// film that follows a plan, because there the app knows what happens in every scene.
import { sceneAt } from './change.js';
import { el } from './dom.js';
import { otherwise } from './otherwise.js';
import { button, copier, hint, part } from './pilot-parts.js';

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Everything that is written down so far, in the order of the film. load(): gives the text for Claude.   forget(id): takes one of them back.
// It shows a list of { id, n, name, at, words }, at being where in the film that is, or null, and how many there are in the whole film.
export const writtenDown = ({ load, forget }) => part({ class: 'written-down' }, (notes, all = notes.length) => (notes.length ? [
  el('p', {}, [el('strong', { textContent: 'You wrote down' })]),
  el('ul', { class: 'plain-list' }, notes.map(({ id, n, name, at, words }) => el('li', {}, [`Scene ${n}, "${name}"${at === null ? '' : `, at ${clock(at)}`}: \u201c${words}\u201d `, button('Take it back', () => forget(id), { class: 'text' })]))),
  copier(load, all > 1 ? `Copy all ${all} for Claude` : 'Copy it for Claude', 'With the moment in the film, and how that scene is set. No picture is in it. Paste it into the chat with Claude.'),
] : []));

// Beside the film. film: its video.   starts: [{ id, at }], where the scenes begin in it.   project(): the open video.   open(id, at): shows that scene, at being how many seconds into
// it they have stopped.   notes: see writtenDown.
export function stopHere({ film, starts, project, open, notes }) {
  const here = () => { const { id, at } = starts[sceneAt(starts.map((s) => s.at), film.currentTime)]; return { id, at: Math.max(0, film.currentTime - at) }; };
  const says = hint('');
  const tell = () => { const n = project().scenes.findIndex((s) => s.id === here().id); says.textContent = `That is scene ${n + 1} now, "${project().scenes[n]?.title}", at ${clock(film.currentTime)}.`; };
  for (const moment of ['timeupdate', 'seeked']) film.addEventListener(moment, tell);
  tell();
  const written = writtenDown(notes);
  const box = el('div', { class: 'stop-here' }, [
    el('p', { textContent: 'Something in it isn\'t right? Stop the film there, and press this.' }),
    el('div', { class: 'row' }, [button('Something is wrong here', () => { film.pause(); const { id, at } = here(); open(id, at); })]), says, written.node,
  ]);
  box.show = () => written.show(notesOf(project(), starts));
  box.into = (id, second) => { const begins = starts.find((s) => s.id === id)?.at; return begins === undefined || !Number.isFinite(second) ? null : Math.max(0, second - begins); }; // how many seconds into that scene
  return box;
}
// The notes as they are shown, out of the ones of the review. starts: where the scenes begin in the film, as far as it is known.
export function notesOf({ scenes, review }, starts = []) {
  const begins = (id) => starts.find((s) => s.id === id)?.at;
  return (review?.notes ?? []).map(({ id, scene, at, words }) => ({ id, n: scenes.findIndex((s) => s.id === scene) + 1, name: scenes.find((s) => s.id === scene)?.title, at: at === null || begins(scene) === undefined ? null : begins(scene) + at, words }));
}

// What stands in the check scene by scene after "Something is wrong". Whatever is in a scene of somebody's own files stands and moves as the plan says, so making it once more as it is
// changes nothing.   project, api, base, flush, take: as everywhere on the page of a video.   safely(work): shows what goes wrong.   pilot({ line }): opens the window of the Autopilot, where the new scene is asked about, or the line of a scene.
// openScene(id): opens it with all its settings.
export function wrongHere({ project, api, base, safely, flush, take, pilot, openScene }) {
  const film = '/api/autopilot/film';
  const send = async (body, at) => { await flush(); await api(film, { method: 'POST', body: { ...body, of: project().id } }); pilot(at); };
  let offered = { key: '', box: null }; // it stays there as long as the scene is the same one, also when the page is drawn anew
  const changesIn = (s) => {
    const key = `${project().id} ${s.id} ${s.clip}`;
    if (offered.key !== key) offered = { key, box: otherwise({ ask: async () => { await flush(); return api(`${film}?scene=${s.id}&of=${project().id}`); }, take: safely((change) => send({ scene: s.id, change })) }) };
    return offered.box;
  };
  // s: the scene, see describeReview.   said: { at, note }, what they have said so far, at being how many seconds into the scene they have stopped, or null.   written(): it is written
  // down.   cancel(): there is nothing wrong after all.
  return (s, said, { written, cancel }) => {
    const field = el('textarea', { rows: 2, maxLength: 300, value: said.note, placeholder: 'In your own words, for example: the sky is too dark here', oninput: () => { said.note = field.value; down.disabled = !field.value.trim(); } });
    const down = button('Write it down', safely(async () => { await flush(); take(await api(`${base()}/review`, { method: 'POST', body: { sceneId: s.id, state: 'note', at: said.at, note: field.value } })); written(); }), { disabled: !said.note.trim() });
    return [
      el('p', {}, [el('strong', { textContent: 'What should be different here?' })]),
      changesIn(s),
      s.voice ? el('div', { class: 'row' }, [button('The line should sound different', project().shots?.[s.id]?.recording ? () => openScene(s.id) : safely(() => send({ hear: true }, { line: s.id })), { class: 'chip' })]) : null, // a recording of their own is made anew where they have made it
      hint('Everything else stays as it is. You see or hear the new one first, and after your yes the film is joined again.'),
      el('label', {}, ['Something else?', field]),
      el('div', { class: 'row' }, [down, button('Cancel', cancel, { class: 'quiet' })]),
      el('p', { class: 'hint' }, ['The app can\'t change that by itself. It is written down beside your film, and from there you can copy it for Claude. Or ', button('change the scene yourself', () => openScene(s.id), { class: 'text' }), '.']),
    ];
  };
}
