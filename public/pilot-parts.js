// What the pages of the Autopilot, the AI Lab and the report of a video have in common.
import { el } from './dom.js';

export const hint = (text, more = {}) => el('p', { class: 'hint', textContent: text, ...more });
export const button = (textContent, onclick, more = {}) => el('button', { type: 'button', textContent, onclick, ...more });
export const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
export const long = (s) => (s < 50 ? 'less than a minute' : s < 90 ? 'about a minute' : s < 5400 ? `about ${Math.round(s / 60)} minutes` : `about ${(s / 3600).toFixed(1).replace('.0', '')} hours`);
export const upper = (text) => text.charAt(0).toUpperCase() + text.slice(1);
// Several things that are said one after the other, each a sentence of its own, whether it ends like one or not. One alone stays as it is.
export const inSentences = (...said) => { const all = said.filter(Boolean); return all.length > 1 ? all.map((x) => (/[.!?]$/.test(x) ? x : `${x}.`)).join(' ') : all[0] ?? ''; };
export const gb = (bytes) => `${Math.round(bytes / 2 ** 30)} GB`;
export const size = (bytes) => (bytes >= 10 * 2 ** 30 ? gb(bytes) : bytes >= 2 ** 30 ? `${(bytes / 2 ** 30).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 2 ** 20))} MB`);
// "2:14 AM" today, and "Dec 28, 2:14 AM" before that.
export function when(at) {
  const d = new Date(at);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${time}`;
}
// Copies a text that has to be fetched first. A page may only copy right when somebody presses, and for that Safari takes a promise of the text.
// Where nothing may be copied, the text is shown, so that somebody can do it by hand.
// about: what is in it.
export function copier(load, text = 'Copy it for Claude', about = 'Times, faults, what you chose and what is said in the video, to paste into the chat with Claude. No key and no picture is in it.') {
  const says = hint(about);
  const box = el('div', { class: 'copier' });
  const press = button(text, async () => {
    press.disabled = true;
    const coming = load();
    try {
      if (window.ClipboardItem && navigator.clipboard?.write) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': coming.then((t) => new Blob([t], { type: 'text/plain' })) })]);
      else await navigator.clipboard.writeText(await coming);
      says.textContent = 'Copied. Paste it into the chat with Claude.';
    } catch {
      try {
        const area = el('textarea', { readOnly: true, rows: 8, value: await coming, 'aria-label': 'What happened on this Mac' });
        box.replaceChildren(hint('Press Command and C to copy it, and paste it into the chat with Claude.'), area);
        area.focus(); area.select();
      } catch (err) { says.textContent = err.message; }
    }
    press.disabled = false;
  });
  box.append(press, says);
  return box;
}
// The stories that were written with this one and not chosen, folded away. take(n): somebody would rather have that one.
// says: what stands on the fold, for other ones than those.
export const saysEarlier = (n) => (n === 1 ? 'The story before this one is still here. Read it' : `The ${n} stories before this one are still here. Read them`);
export const otherStories = (others, take, { onRead = () => {}, busy = false, card = false, says = '' } = {}) => el('details', { class: `other-stories${card ? ' card' : ''}`, ontoggle: onRead }, [
  el('summary', { textContent: says || (others.length === 1 ? 'It wrote another story too. Read it' : `It wrote ${others.length} other stories too. Read them`) }),
  ...others.map(({ n, title, lines }) => el('div', { class: 'other-story' }, [title ? el('strong', { textContent: title }) : null, el('ol', {}, lines.map((line) => el('li', { textContent: line }))), button('Take this one', () => take(n), { disabled: busy })])),
]);
export const badge = (text, kind = '') => el('span', { class: `badge ${kind}`, textContent: text });

// A part of a page that is only drawn again when something in it has changed. So no button goes away under somebody's finger, and nothing
// that they are writing is lost.
export function part(props, draw) {
  const node = el('section', props);
  let was;
  return { node, show(...data) { const now = JSON.stringify(data) ?? ''; if (now !== was) { was = now; const made = [].concat(draw(...data) ?? []).filter(Boolean); node.replaceChildren(...made); node.hidden = !made.length; } }, forget() { was = undefined; } };
}

// Which voice speaks: the one of somebody's own ElevenLabs plan that fits this kind of video, or the free one of this Mac. The page always says
// which one it is and what it takes, before anybody presses anything. plan: { ready, left, names, silent }, see planVoice in
// src/autopilot/index.js. versions: how many have to be spoken.
const CREDITS = 18; // for a second of a video, with the directions for the voice
export const STAYS_OPEN = 'Leave this page open meanwhile, because it draws the pictures.';
export const creditsFor = (seconds, versions = 1) => Math.ceil((seconds * versions * CREDITS) / 50) * 50;
export const planTakes = (plan, credits) => `That takes about ${credits} of the credits it includes${plan.left ? ` (${plan.left.toLocaleString('en-US')} left)` : ''}, and no money.`;
export const voiceWords = (plan, mode, on, credits) => (plan.silent.includes(mode) ? 'Nobody speaks in it, only the words are on the screen. That is how you saved the settings for this kind of video.'
  : !plan.ready ? 'The free voice of this Mac speaks. For a better one, connect ElevenLabs under "Voices".' : on && plan.names[mode] ? `${plan.names[mode]} from your ElevenLabs plan speaks. ${planTakes(plan, credits)}` : 'The free voice of this Mac speaks. It uses no credits.');
// The same for the versions of a finished video. says: who has to say something new, see saysAgain in src/lab/index.js.
export const newWords = (plan, id, on, { name, credits }) => (id === 'voice' ? (on ? `The other voices come from your ElevenLabs plan. ${planTakes(plan, credits)}` : 'Only the free voices of this Mac are compared. They use no credits.')
  : on ? `${name} from your ElevenLabs plan says what is new. ${planTakes(plan, credits)}` : 'The free voice of this Mac speaks in every version, because two voices would be a second difference. It uses no credits.');
export const voiceChips = (plan, mode, on, set) => (plan.ready && plan.names[mode] ? el('div', { class: 'row', role: 'radiogroup', 'aria-label': 'Who speaks' }, [[true, `Voice: ${plan.names[mode]}`], [false, 'Free voice']].map(([value, text]) => button(text, () => set(value), { class: 'chip', 'aria-pressed': String(on === value) }))) : null);

// The steps of a job as one thin line, with the name of the one that is worked on.
export function track(steps, at) {
  const done = steps.filter((s) => s.state === 'done').length;
  const now = at ?? Math.min(steps.length, done + 1);
  return el('div', { class: 'track' }, [
    el('div', { class: 'track-line', role: 'img', 'aria-label': `Step ${now} of ${steps.length}: ${steps[now - 1]?.name ?? 'done'}` }, steps.map((s) => el('span', { class: s.state, title: `${s.name}: ${{ done: 'done', working: 'now', asking: 'waits for you', failed: 'did not work', waiting: 'later' }[s.state] ?? ''}` }))),
    el('p', { class: 'hint', textContent: done === steps.length ? 'All steps are done' : `Step ${now} of ${steps.length}: ${steps[now - 1].name}` }),
  ]);
}

// A name, a bar and a number in one row. Everything stands under each other, so the bars can be compared. open: how much of the whole
// nobody could look at, which is drawn as a gap with a frame and never as lost points.
export function meters(rows, { label = '' } = {}) {
  return el('div', { class: 'meters', role: 'table', 'aria-label': label }, rows.map(({ name, share, open = 0, text, title = '' }) => el('div', { class: 'meter', role: 'row', title }, [
    el('span', { role: 'cell', textContent: name }),
    el('span', { class: 'bar', role: 'presentation' }, [el('i', { style: `width: ${(share * 100).toFixed(1)}%` }), ...(open > 0.005 ? [el('u', { style: `width: ${(open * 100).toFixed(1)}%` })] : [])]),
    el('span', { class: 'figure', role: 'cell', textContent: text }),
  ])));
}

// Plays the videos in a box together, from the beginning, or stops all of them. Only the last one is heard, because nobody understands two at once. Played alone, each has its sound again.
export function together(box) {
  const all = [...box.querySelectorAll('video')];
  const go = all.some((v) => v.paused || v.ended);
  for (const v of all) {
    if (!go) { v.pause(); continue; }
    if (v !== all.at(-1) && !v.muted) { v.muted = true; v.addEventListener('pause', () => { v.muted = false; }, { once: true }); }
    v.currentTime = 0;
    v.play().catch(() => {});
  }
}

// A film that stands still looks like a picture. So there is a sign on it that plays it, as long as it hasn't begun, and again when it is over. The browser's own bar
// comes with the first play: some browsers lay a second sign of their own in the middle of a film that hasn't begun, right on whoever is seen there.
export function playSign(film) {
  film.controls = false;
  const sign = el('button', { type: 'button', class: 'play-sign', title: 'Play it', 'aria-label': 'Play it', onclick: () => film.play().catch(() => {}) });
  film.addEventListener('play', () => { sign.hidden = true; film.controls = true; });
  film.addEventListener('ended', () => { sign.hidden = false; });
  film.addEventListener('click', () => { if (!film.controls) sign.click(); }); // anywhere in the picture. With its bar the browser does that by itself
  film.after(sign);
}
