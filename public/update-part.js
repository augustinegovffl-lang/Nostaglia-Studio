// The newest version of this app, behind "Update" on top of the page: what is there, one press to get it, and how far that is. What it does stands in src/update.js. The
// app closes itself for a moment in the middle of it, so this page waits until it is back.
import { el } from './dom.js';
import { button, hint, many, when } from './pilot-parts.js';

const mb = (bytes) => `${bytes < 1e7 ? Math.max(0.1, bytes / 1e6).toFixed(1) : Math.round(bytes / 1e6)} MB`;
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const AWAY = 130; // so many looks, one every 0.7 seconds, until the app has to be open again. Counted, because a Mac that sleeps in the middle of it loses none
const quietly = () => fetch('/api/update').then((r) => (r.ok ? r.json() : null), () => null); // without the line that the app isn't running

// box: the window. api(url, { method, body }). done(): the page has to load itself again.
export async function updateWindow(box, { api, done }) {
  const says = el('div', { class: 'updates', 'aria-live': 'polite' });
  const close = button('Close', () => box.close(), { class: 'quiet' });
  const show = (...parts) => says.replaceChildren(...parts.filter(Boolean));
  const line = (textContent, more = {}) => el('p', { textContent, ...more });
  const act = (what) => async () => {
    try { draw(await api('/api/update', { method: 'POST', body: { what } })); } catch (err) { draw({ step: 'failed', said: err.message }); }
  };
  const again = () => { show(line('Looking for a newer version')); return act('look')(); };
  async function follow() {
    await wait(600);
    if (!box.open) return; // the new version is still fetched, and waits until somebody presses "Update" again
    const u = await quietly();
    if (u) draw(u); else await away();
  }
  const back = () => { document.body.classList.remove('updating'); close.hidden = false; };
  async function away() {
    document.body.classList.add('updating');
    close.hidden = true;
    show(line('The app opens again with the new version now. This page comes back by itself.'), el('progress'));
    for (let left = AWAY; left > 0; left -= 1, await wait(700)) {
      const u = await quietly();
      if (!u?.last && u?.step !== 'failed') continue;
      back();
      if (u.last) { box.close(); done(); } else draw(u);
      return;
    }
    back();
    show(line('The app hasn\'t opened again by itself. Open it with its icon on your Desktop, and load this page again. Your films are all there.', { class: 'warn', role: 'alert' }));
  }
  function draw(u) {
    if (u.step === 'same') show(line(`You have the newest version. It is from ${when(u.at)}.`));
    else if (u.step === 'newer') {
      const get = button('Get it', () => { get.disabled = true; act('get')(); }, { class: 'primary big' });
      show(line(`There is a newer version, from ${when(u.at)}.`), u.news && line(`New in it: ${u.news.replace(/[^.!?]$/, '$&.')}`),
        hint(`It is ${mb(u.bytes)} and takes about a minute. Your films, pictures and settings stay as they are. The app closes for a moment, and this page comes back by itself.`), get);
      get.focus();
    } else if (u.step === 'getting') { show(line(u.files ? `Getting it: ${u.done} of ${many(u.files, 'file')}` : 'Getting it'), el('progress', { max: u.files || 1, value: u.done })); follow(); }
    else if (u.step === 'trying') { show(line('Trying it once, before it takes the place of the one that you have'), el('progress')); follow(); }
    else if (u.step === 'ready') act('change')(); // somebody looks at this window, so nobody is writing or making anything
    else if (u.step === 'closing') away();
    else if (u.step === 'failed') show(line(u.said, { class: 'warn', role: 'alert' }), hint('Nothing was changed. You have the same version as before.'), button('Try again', start));
    else again();
  }
  async function start() {
    const u = await quietly();
    if (u && ['getting', 'trying', 'ready', 'closing'].includes(u.step)) draw(u); else await again();
  }
  box.replaceChildren(el('div', { class: 'between' }, [el('h2', { textContent: 'The newest version of this app' }), close]), says);
  if (!box.open) box.showModal();
  await start();
}

// How the last update has ended, once, on top of the page. place: a paragraph for it.
export async function tellUpdate(place, api) {
  const { last } = await quietly() ?? {};
  if (!last) return;
  const read = () => api('/api/update', { method: 'POST', body: { what: 'read' } }).catch(() => {});
  if (last.step === 'done') read();
  place.replaceChildren(last.step === 'done' ? `You have the newest version now, from ${when(last.at)}. ` : 'The new version didn\'t open on this Mac, so you have the one from before again. Your films are all there. Tell Claude about it. ',
    button('OK', () => { place.hidden = true; if (last.step !== 'done') read(); }, { class: 'text' }));
  place.hidden = false;
}
