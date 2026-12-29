// What the app believes you like in ten things, what it is counted from, and what is done with it. One press corrects each of them, and every video
// that counts can be left out. What it shows comes from src/autopilot/taste.js.
import { el } from './dom.js';
import { badge, button, hint, many } from './pilot-parts.js';

const KIND = { said: '', counted: '', hint: 'open', open: 'open' };
const MOST = 6; // so many videos of each side are shown before somebody wants to see all

// api(url, more): asks the server. open(project): shows a video in the app.
export function tastePart(api, { open }) {
  const node = el('div', { class: 'taste' });
  const failed = el('p', { class: 'warn', role: 'alert', hidden: true });
  let now = null;
  let whole = false;
  async function ask(body, mode = now?.mode) {
    failed.hidden = true;
    try {
      now = body ? await api('/api/autopilot/taste', { method: 'PUT', body: { ...body, mode } }) : await api(`/api/autopilot/taste${mode ? `?mode=${mode}` : ''}`);
      draw();
    } catch (err) { Object.assign(failed, { textContent: err.message, hidden: false }); if (!now) node.replaceChildren(failed); }
  }

  const row = (a) => el('li', {}, [
    el('div', { class: 'between' }, [el('strong', { textContent: a.name }), badge(a.state, KIND[a.how])]),
    a.says.length ? el('p', { textContent: a.says.join(' ') }) : null,
    a.choices.length ? el('div', { class: 'row tight', role: 'group', 'aria-label': `${a.name}: what do you like?` }, a.choices.map((c) => button(c.says, () => ask({ aspect: a.id, choice: c.on ? null : c.id }), {
      class: `chip${c.believed && !c.on ? ' guess' : ''}`, 'aria-pressed': String(c.on), title: c.on ? 'You said so. Press again to take it back.' : 'Press this when you know that you like it',
    }))) : null,
    a.called.good + a.called.bad ? hint(`You called it good in ${many(a.called.good, 'video')} and bad in ${a.called.bad}.`) : null,
    a.known.length ? hint(a.id === 'story' ? a.known.map((k) => `${k.name}: ${k.text}.`).join(' ') : `So far: ${a.known.map((k) => `${k.name} (${k.text})`).join(', ')}.`) : null,
    a.before ? hint(`You asked for this before: ${a.before.said} ${a.before.does}`) : null,
    a.used.length ? el('p', { class: 'used' }, [el('strong', { textContent: 'New videos: ' }), a.used.join(' ')]) : null,
  ].filter(Boolean));

  const film = (v) => el('li', { class: v.on ? '' : 'off' }, [
    v.picture ? el('img', { src: v.picture, alt: '', loading: 'lazy' }) : v.url ? el('video', { src: `${v.url}#t=0.6`, muted: true, playsInline: true, preload: 'metadata' }) : el('span', { class: 'blank' }),
    el('div', {}, [
      v.url ? button(v.title, () => open(v.project), { class: 'link' }) : el('span', { textContent: `${v.title} (deleted)` }),
      v.words ? el('p', { textContent: `"${v.words}"` }) : null,
      hint(v.is.map((i) => i.says).join(', ')),
      button(v.on ? 'Don\'t count this one' : 'Count it again', () => ask({ project: v.project, file: v.file, counts: !v.on }), { class: 'link' }),
    ].filter(Boolean)),
  ]);
  const side = (title, list, none) => el('section', {}, [el('h4', { textContent: `${title} (${list.length})` }), list.length ? el('ul', { class: 'bare' }, (whole ? list : list.slice(0, MOST)).map(film)) : hint(none)]);

  function draw() {
    const known = now.kinds.filter((k) => k.judged || k.stated || k.id === now.mode);
    const others = now.kinds.filter((k) => !known.includes(k));
    const more = Math.max(now.liked.length, now.rejected.length) > MOST;
    node.replaceChildren(...[
      hint('The app looks at what the videos were like that you liked, that you did not like, and that you chose in the AI Lab. New videos of the same kind are made with it. It only counts, no AI model is trained.'),
      hint('Do you know what you like? Press it. That always wins, and pressing it again takes it back.'),
      el('div', { class: 'row', role: 'radiogroup', 'aria-label': 'Which kind of video' }, [...known, ...others].map((k) => button(k.judged ? `${k.name} (${k.judged})` : k.name, () => ask(null, k.id), { class: 'chip', role: 'radio', 'aria-checked': String(k.id === now.mode), 'aria-pressed': String(k.id === now.mode) }))),
      failed,
      el('ul', { class: 'bare aspects' }, now.aspects.map(row)),
      el('h3', { textContent: 'The videos that this comes from' }),
      now.judged ? el('div', { class: 'examples' }, [side('You liked', [...now.liked, ...now.mixed], 'None yet.'), side('You did not like', now.rejected, 'None yet.')])
        : hint('You have not judged a video of this kind yet. Open one and press "Good" or "Not good" in its report, that is enough to begin with.'),
      more && !whole ? button('Show all', () => { whole = true; draw(); }) : null,
    ].filter(Boolean));
  }
  return { node, load: () => ask() };
}
