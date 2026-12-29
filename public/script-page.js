// The window "Check a script": what the words of a script show before anything is made from it, and other first lines for it.
//   start      { text, mode, seconds, title }, from the open video or empty
//   modes      { id: name }
//   check(script) and openings(script) ask the server, see /api/script in server.js
import { el } from './dom.js';

const PARTS = { hook: 'Opening', story: 'Story', pacing: 'Pace' };
const small = (text) => el('p', { class: 'hint', textContent: text });
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
// What was found, in one sentence. Full points only mean that nothing wrong was found.
export function inShort({ stop, why, parts, findings }) {
  if (stop) return `Not ready to film. ${why}`;
  const [have, of] = ['points', 'of'].map((key) => parts.reduce((n, p) => n + p[key], 0));
  const serious = findings.filter((f) => f.serious).length;
  return `${have} of the ${of} points that words alone can show. ${serious ? `${serious === 1 ? 'One thing' : `${serious} things`} should be fixed before filming.` : findings.length ? 'Nothing serious, only small things.' : 'No fault found.'}`;
}

export function scriptWindow(box, { start, modes, check, openings }) {
  const words = el('textarea', { rows: 12, value: start.text ?? '', placeholder: 'Paste your script here, one sentence per line', 'aria-label': 'Your script' });
  const mode = el('select', { 'aria-label': 'Kind of video' }, Object.entries(modes).map(([value, textContent]) => el('option', { value, textContent, selected: value === start.mode })));
  const seconds = el('input', { type: 'number', min: 5, max: 90, value: start.seconds ?? 70, 'aria-label': 'Length in seconds' });
  const title = el('input', { type: 'text', value: start.title ?? '', placeholder: 'Title, if you have one', 'aria-label': 'Title' });
  const cover = el('input', { type: 'text', placeholder: 'Words on the cover, if any', 'aria-label': 'Words on the cover' });
  const [status, result, others] = [el('p', { class: 'hint', role: 'status' }), el('div'), el('div')];
  const script = () => ({ mode: mode.value, text: words.value, seconds: Number(seconds.value), title: title.value, cover: cover.value });

  const finding = (f, lines) => el('li', {}, [
    el('strong', { class: f.serious ? 'warn' : '', textContent: f.text }), ` ${f.fix}`,
    ...(f.line === null || f.line === undefined ? [] : [small(`Line ${f.line + 1}: “${lines[f.line]}”`)]),
  ]);
  function show({ lines, check: seen, title: pair, pack }) {
    result.replaceChildren(
      el('h3', { textContent: inShort(seen) }),
      el('p', {}, seen.parts.map((p) => el('span', { class: p.points === p.of ? 'badge' : 'badge less', textContent: `${PARTS[p.id]}: ${p.points} of ${p.of}` }))),
      ...(seen.findings.length ? [el('ul', {}, seen.findings.map((f) => finding(f, lines)))] : []),
      ...(seen.slow.length ? [el('details', {}, [el('summary', { textContent: `Where it might drag (${seen.slow.length})` }), small('A guess from the words alone. Nobody has watched it yet.'), el('ul', {}, seen.slow.map((s) => el('li', { textContent: `About ${clock(s.at)}: “${lines[s.line]}” ${s.text}` })))])] : []),
      ...(pair ? [el('h3', { textContent: 'Title and cover' }), pair.findings.length ? el('ul', {}, pair.findings.map((f) => finding(f, lines))) : small('Nothing wrong with them.')] : []),
      el('details', {}, [el('summary', { textContent: 'What was looked at' }), el('ul', {}, seen.parts.flatMap((p) => p.evidence.map((e) => el('li', { textContent: `${e.good ? 'Yes' : 'No'}: ${e.text}${e.kind === 'judged' ? ' (an impression)' : ''}` })))),
        ...(pack.hook ? [small(`Second opinion, not counted: the original tool of the YouTube skill gives the first line ${pack.hook.verdict} of 100${pack.title ? ` and the title ${pack.title.score}` : ''}. It was made for people who give advice on camera, so good openings of a story score low there.`)] : [])]),
      small(`It can not tell from words: ${seen.unverified.join(', ')}.`),
    );
  }
  const busy = async (text, work) => {
    status.textContent = text;
    buttons.forEach((b) => { b.disabled = true; });
    try { await work(); status.textContent = ''; } catch (err) { status.textContent = err.message; } finally { buttons.forEach((b) => { b.disabled = false; }); }
  };
  const look = () => busy('Reading it…', async () => show(await check(script())));
  // A new first line only goes into the text here. The video itself stays as it is.
  const use = (text) => {
    const [, ...rest] = words.value.trim().split('\n');
    words.value = [text, ...rest].join('\n');
    others.replaceChildren();
    look();
  };
  const think = () => busy('The free writer on your Mac is thinking. This takes a minute or two.', async () => {
    const { openings: all } = await openings(script());
    others.replaceChildren(el('h3', { textContent: 'First lines' }), small(all.length > 1 ? 'The one you have now is among them. Read them aloud and trust your ear more than the points.' : 'This time nothing usable came back: it only repeated lines of the story or told about something else. Try once more.'), el('ul', {}, all.map((o) => el('li', {}, [
      `“${o.text}” `, el('span', { class: 'hint', textContent: `${o.points} of ${o.of}${o.now ? ', the one you have now' : ''} ` }), ...(o.now ? [] : [el('button', { type: 'button', class: 'text', textContent: 'Try this one', onclick: () => use(o.text) })]),
    ]))));
  });
  const buttons = [el('button', { type: 'button', class: 'primary', textContent: 'Check it', onclick: look }), el('button', { type: 'button', textContent: 'Think up other first lines', onclick: think })];

  box.replaceChildren(
    el('div', { class: 'between' }, [el('h2', { textContent: 'Check a script' }), el('button', { type: 'button', class: 'quiet', textContent: 'Close', onclick: () => box.close() })]),
    small('Finds faults in a script before your Mac spends hours on it. It is free and stays on your Mac. It can not tell whether a story is funny or touching: that is for you.'),
    words, el('div', { class: 'row' }, [mode, el('label', { class: 'seconds' }, ['Seconds', seconds])]), el('div', { class: 'finding' }, [title, cover]), el('div', { class: 'row' }, buttons), status, result, others,
  );
  box.showModal();
  if (words.value.trim()) look();
}
