// What somebody says in their film, asked for once, before its scenes are made, see asksWords in src/autopilot/directed.js. Whoever only follows the bright buttons never comes by the box for
// it on the page of the film. And a line that is written later makes its scene longer, so they would have to look at that scene once more.
import { linesIn } from './composite/stories.js';
import { el } from './dom.js';
import { button, hint } from './pilot-parts.js';

// film: { asksWords } as the page knows it. api(url, { method, body }).   Gives whether it goes on with what they have pressed: yes at once when there is nothing to ask, and no when they
// have closed the window without an answer, or when it is a second press while the first one is on its way.
let asks = false;
export async function askForLines(film, api) {
  if (!film?.asksWords) return true;
  if (asks) return false;
  asks = true;
  try {
    // Somebody may have written them a second ago on the page of the film, and what the button knows is older than that. So it is looked up once more, or their lines would be written over.
    const { project, asksWords } = (await api('/api/autopilot')).film ?? {};
    return !asksWords || await ask(project, asksWords, api);
  } finally { asks = false; }
}
function ask(project, moments, api) {
  return new Promise((done) => {
    let answered = false;
    const failed = el('p', { class: 'warn', role: 'alert', hidden: true });
    const keep = async (speaks) => {
      go.disabled = none.disabled = true;
      try {
        await api(`/api/projects/${project}`, { method: 'PUT', body: { words: Object.fromEntries(moments.map(({ key }, i) => [key, speaks ? fields[i].value.trim() : ''])) } });
        answered = true;
        box.close();
      } catch (err) { Object.assign(failed, { textContent: err.message, hidden: false }); none.disabled = false; look(); }
    };
    const look = () => { go.disabled = !fields.some((f) => f.value.trim()); };
    // Somebody who has all their lines in one piece pastes them into one field, and each one goes to its moment.
    const paste = (e, from) => {
      const each = linesIn(e.clipboardData.getData('text'), moments.slice(from));
      if (!each) return;
      e.preventDefault();
      for (const [i, text] of each.entries()) fields[from + i].value = text;
      look();
      go.focus();
    };
    const fields = moments.map((_, i) => el('textarea', { rows: 1, maxLength: 400, placeholder: 'Leave it empty for no words', oninput: look, onpaste: (e) => paste(e, i) }));
    const go = button('Go on with these lines', () => keep(true), { class: 'primary big', disabled: true });
    const none = button('Nobody speaks in it', () => keep(false), { class: 'quiet' });
    const box = el('dialog', { class: 'card lines-first', 'aria-label': 'What you say in your film', onclose: () => { box.remove(); done(answered); } }, [
      el('div', { class: 'between' }, [el('h2', { textContent: 'What do you say in your film?' }), button('Close', () => box.close(), { class: 'quiet' })]),
      el('p', { textContent: 'Write your lines before the scenes are made, so that every scene gets the time that your words need. You can paste all of them into the first field, each on its own line.' }),
      ...moments.map(({ when }, i) => el('label', {}, [when, fields[i]])),
      hint('Nothing is spoken yet, and it costs nothing. Your lines get their voice when every scene has your yes. You can change them until then, on the page of your film.'),
      failed, el('div', { class: 'row' }, [go, none]),
    ]);
    document.body.append(box);
    box.showModal();
    fields[0].focus();
  });
}
