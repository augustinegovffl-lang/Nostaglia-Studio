// The window behind "Tests": three short tests, each next to the same seconds from before, what Gemma notices in an older video, and how
// sharp this Mac can film. One button makes everything that may be made now. What it means is for the person to say, so nothing here is marked as good by itself.
//   load()                what there is, see describeTests in src/tests.js
//   start(only), stop()   makes the tests, or only one of them
//   judge(id, said)       { verdict: 'better' | 'worse' | null, note }
//   use(quality)          the clip size for new videos
//   voice()               whether ElevenLabs can speak; connect() opens the window for that
//   open(id)              opens a video
import { el, staysOpen } from './dom.js';

const minutes = (s) => (s < 50 ? `${Math.max(1, Math.round(s))} seconds` : s < 90 ? 'a minute' : `${Math.round(s / 60)} minutes`);
const gb = (bytes) => (bytes / 2 ** 30).toFixed(1);
const hint = (text) => el('p', { class: 'hint', textContent: text });
const sizeOf = (s) => `${s.width}x${s.height}`;
const USUAL = { town: 5, gaming: 14, cartoon: 12, eyes: 3, sizes: 15 }; // minutes, a first guess

// What the test on the scenes of the three older videos showed, see "Gemma's hints" in the README.
const EYES_TRIED = 'Tried on 39 scenes of your three older videos, it noticed all 18 that had somebody twice or a stranger in them, and it was wrong about 3 of 18 good ones. It noticed 5 of 7 changed faces. It can\'t judge hands and legs. So it only gives hints, and never keeps or rejects anything.';

export const memoryUsed = (mac) => (mac ? `The Mac used up to ${gb(mac.most)} of ${Math.round(mac.total / 2 ** 30)} GB${(mac.swapMost ?? 0) - (mac.swapBefore ?? 0) > 2 ** 30 ? ', and moved some of it to the disk, which is slow' : ''}.` : '');
// What was measured for a test, in sentences.
export function numbersOf(t) {
  return [
    t.earlier ? 'This was filmed before you pressed the button.' : `Making it took ${minutes(t.took)}.`,
    t.filming ? `The filming alone took ${minutes(t.filming)}, in ${t.clip}${t.tries?.some((n) => n > 1) ? `, with ${t.tries.reduce((n, v) => n + v, 0)} tries for two clips` : ''}.` : '',
    memoryUsed(t.filmingMac ?? t.mac),
    t.credits ? `The voice took ${t.credits} credits of your ElevenLabs plan. It cost $0 on top.` : 'It cost $0.',
    t.voice?.name ? `${t.voice.name} speaks.` : '',
  ].filter(Boolean);
}
const finer = (s, usual) => Math.round((s.detail / usual.detail - 1) * 100);
export function sizeLine(s, usual) {
  if (s.error) return `${sizeOf(s)}: this Mac could not film it. ${s.error}`;
  if (s === usual) return `${sizeOf(s)}, as until now: two seconds take ${minutes(s.seconds)}.`;
  const more = finer(s, usual);
  return [`${sizeOf(s)}: ${more > 2 ? `${more}% more fine detail` : 'no more detail to see'}, takes ${(s.seconds / usual.seconds).toFixed(1)} times as long.`, s.strained && 'It was too much for the memory.', s.unsteady && 'The picture was not steady.', s.tooLong && 'It was too much for a clip of five seconds.'].filter(Boolean).join(' ');
}
export const eyesLine = (e) => `Gemma looked at ${e.looked} scene${e.looked === 1 ? '' : 's'} of \u201c${e.title}\u201d in ${minutes(e.took)}. ${memoryUsed(e.mac)}`.trim();
// Everything as plain text, to send to somebody who helps.
export function asText({ tests, eyes, sizes }) {
  const usual = sizes.sizes?.[0];
  return [
    'Tests in Nostalgia Studio',
    ...tests.map((t) => (t.after ? `Test ${t.n}, ${t.name}: ${numbersOf(t).join(' ')}${t.length ? ` ${t.length} s, ${t.width}x${t.height}.` : ''}${t.problems?.length ? ` Found: ${t.problems.join(' ')}` : ''}${t.notes?.length ? ` Notes: ${t.notes.join(' ')}` : ''}${t.verdict ? ` I said: ${t.verdict}${t.note ? `, "${t.note}"` : ''}.` : ''}` : `Test ${t.n}, ${t.name}: ${t.error ? `failed. ${t.error}` : 'not made yet.'}`)),
    ...(eyes?.at ? [eyesLine(eyes), ...eyes.hints.map((h) => `Scene ${h.n}: ${h.text}`)] : []),
    ...(usual ? ['Clip sizes:', ...sizes.sizes.map((s) => `${sizeLine(s, usual)} ${s.seconds ?? '-'} s, ${memoryUsed(s.mac)}`), sizes.proof ? `Five seconds in ${sizeOf(sizes.proof)}: ${sizes.proof.error ?? `${sizes.proof.seconds} s, ${memoryUsed(sizes.proof.mac)}`}` : '', sizes.best ? `Suggested: ${sizes.best}.` : ''] : []),
  ].filter(Boolean).join('\n');
}

export function testsWindow(box, { load, start, stop, judge, use, voice, connect, open }) {
  let data = null;
  let saying = null; // the test whose note is being written
  let failed = '';
  let shown = '';
  const [top, list] = [el('div', { class: 'go' }), el('div')];

  const act = (work) => async () => {
    failed = '';
    try { data = await work() ?? data; } catch (err) { failed = err.message; }
    draw(true);
  };
  const button = (textContent, work, more = {}) => el('button', { type: 'button', textContent, onclick: act(work), ...more });

  // ---------- What to do next ----------
  function next() {
    const { running, next: ids, tests } = data;
    if (running) {
      return [
        el('p', { role: 'status' }, [el('strong', { textContent: `${running.name}${running.of > 1 ? `, ${running.n} of ${running.of}` : ''}: ` }), `${running.step}.${running.secondsLeft > 60 ? ` About ${minutes(running.secondsLeft)} left for this step.` : ''}`]),
        el('div', { class: 'row' }, [button('Stop', stop), el('span', { class: 'hint', textContent: `${staysOpen('Leave this page open, because it draws the town. ')}You can use your Mac for something else.` })]),
      ];
    }
    const look = tests.find((t) => t.after && !t.verdict);
    const later = tests.find((t) => t.waits);
    if (!ids.length) return [el('p', { textContent: look ? `${later ? '' : 'Everything is made. '}Look at test ${look.n} below and say what you think.${later && look.name === later.waits ? ` Then test ${later.n} comes next.` : ''}` : 'Everything is made, and you have looked at it.' })];
    const long = Math.max(5, Math.round(ids.reduce((n, id) => n + (USUAL[id] ?? 15), 0) / 5) * 5);
    const speaks = ids.some((id) => ['town', 'cartoon'].includes(id));
    return [
      el('div', { class: 'row' }, [
        button(ids.length < 3 && tests.some((t) => t.after) ? 'Go on with the tests' : 'Make the tests', () => start(), { class: 'primary big' }),
        el('span', { class: 'hint', textContent: `About ${long} minutes. Nothing is bought or downloaded.` }),
      ]),
      speaks && (voice() ? hint('The voice takes about 130 credits of your ElevenLabs plan.')
        : el('p', { class: 'hint' }, ['The new voice comes from ElevenLabs. ', el('button', { type: 'button', class: 'text', textContent: 'Connect it first', onclick: connect }), ', or you hear a free voice.'])),
    ].filter(Boolean);
  }

  // ---------- One test ----------
  const video = (src, label, muted) => el('figure', {}, [el('video', { src, controls: true, playsInline: true, preload: 'metadata', muted }), el('figcaption', { textContent: label })]);
  function card(t) {
    const badge = t.old ? ['open', 'Out of date'] : t.verdict ? ['', t.verdict === 'better' ? 'You said: better' : 'You said: not yet'] : t.after ? ['open', 'Look at it'] : ['open', t.waits ? 'Waits' : 'Not made yet'];
    const sides = t.after ? el('div', { class: 'versions-beside' }, [t.before && video(t.before, t.again ? 'Last time' : 'Before', true), video(t.after, t.old ? 'Until now' : 'Now', false)].filter(Boolean)) : null;
    const together = () => { const all = [...sides.querySelectorAll('video')]; const go = all.some((v) => v.paused || v.ended); all.forEach((v) => { if (go) { v.currentTime = 0; v.play().catch(() => {}); } else v.pause(); }); };
    const found = [...(t.problems ?? []), ...(t.notes ?? [])];
    const openIt = (textContent, kind) => el('button', { type: 'button', class: kind, textContent, onclick: () => { box.close(); open(t.project); } });
    const note = el('input', { type: 'text', maxLength: 500, value: t.note ?? '', placeholder: 'What is still wrong?', 'aria-label': 'What is still wrong?' });
    return el('section', { class: 'test' }, [
      el('div', { class: 'between' }, [el('h3', { textContent: `Test ${t.n}: ${t.name}` }), el('span', { class: `badge ${badge[0]}`, textContent: badge[1] })]),
      t.after ? el('div', { class: `both${t.before ? '' : ' one'}` }, [
        sides,
        el('div', {}, [
          t.before ? el('div', { class: 'row' }, [el('button', { type: 'button', textContent: 'Play both together', onclick: together })]) : hint('There is no older video of this kind on this Mac to compare it with.'),
          el('p', { textContent: numbersOf(t).join(' ') }),
          el('h4', { textContent: 'Still weak, or only you can say' }),
          el('ul', { class: 'plain-list' }, [...found.map((textContent) => el('li', { class: 'wrong', textContent })), ...t.weak.map((textContent) => el('li', { textContent }))]),
          ...(saying === t.id ? [
            el('div', { class: 'row' }, [note]),
            el('div', { class: 'row' }, [button('Save this', async () => { const now = await judge(t.id, { verdict: 'worse', note: note.value }); saying = null; return now; }, { class: 'primary' }), button('Cancel', () => { saying = null; }, { class: 'quiet' })]),
          ] : t.old ? [
            el('p', { textContent: 'The app films this in a new way now, so make this test again.' }),
            el('div', { class: 'row' }, [button('Make it again', () => start(t.id), { class: 'primary', disabled: !!data.running })]),
          ] : t.verdict ? [
            t.note ? el('p', { class: 'said', textContent: `You wrote: “${t.note}”` }) : null,
            el('div', { class: 'row' }, [button('I changed my mind', () => judge(t.id, { verdict: null }), { class: 'quiet' }), t.verdict === 'worse' ? button('Make it again', () => start(t.id), { disabled: !!data.running }) : null]),
          ] : [el('div', { class: 'row' }, [button('It is better', () => judge(t.id, { verdict: 'better' }), { class: 'primary' }), button('Not good enough yet', () => { saying = t.id; })])]),
          t.project ? el('p', { class: 'hint' }, [openIt('Open this video', 'text')]) : null,
        ]),
      ]) : hint(t.waits ? `${t.about} It waits until you have looked at ${t.waits} and said what you think, or make only this one now.` : t.about),
      t.after || t.error ? null : el('div', { class: 'row' }, [button('Make only this one', () => start(t.id), { disabled: !!data.running })]),
      t.error ? el('p', { class: 'warn', textContent: t.error }) : null,
      t.error ? el('div', { class: 'row' }, [
        t.doubt && t.project ? openIt('Look at it', 'primary') : null,
        button(t.doubt ? 'Go on with it as it is' : 'Try it again', () => start(t.id), { disabled: !!data.running }),
      ].filter(Boolean)) : null,
    ]);
  }

  // ---------- What Gemma sees ----------
  function eyes() {
    const { eyes: e } = data;
    return el('section', { class: 'test' }, [
      el('h3', { textContent: 'What Gemma sees' }),
      ...(e?.at ? [
        el('p', { textContent: eyesLine(e) }),
        e.hints.length ? el('ul', { class: 'plain-list' }, e.hints.map((h) => el('li', { class: 'wrong', textContent: `Scene ${h.n}: ${h.text}` }))) : hint('It found nothing odd.'),
        e.project ? el('p', { class: 'hint' }, ['Is it right? ', el('button', { type: 'button', class: 'text', textContent: 'Open this video', onclick: () => { box.close(); open(e.project); } }), ' and look at the scenes under \u201cCheck it scene by scene\u201d.']) : null,
      ] : [hint('Gemma, the free model that writes the stories, can also see a little. Here it goes through an older video and says what seems odd to it.')]),
      hint(EYES_TRIED),
      e?.error ? el('div', { class: 'row' }, [el('span', { class: 'warn', textContent: e.error }), button('Try it again', () => start('eyes'), { disabled: !!data.running })]) : null,
    ]);
  }

  // ---------- How sharp ----------
  function sizes() {
    const { sizes: all = [], best, proof, use: now, error } = data.sizes;
    const usual = all[0];
    const good = all.find((s) => s.quality === best);
    const using = now && now !== 'full' ? all.find((s) => s.quality === now) : null;
    return el('section', { class: 'test' }, [
      el('h3', { textContent: 'How sharp this Mac can film' }),
      usual ? el('div', { class: 'sizes' }, all.map((s) => el('figure', { class: s === good ? 'best' : '' }, [s.url ? el('video', { src: s.url, muted: true, loop: true, autoplay: true, playsInline: true, preload: 'metadata' }) : el('div', { class: 'blank' }), el('figcaption', { textContent: sizeLine(s, usual) })])))
        : hint('Films the same two seconds in five sizes and measures the time, the memory and how much more there is to see.'),
      good && proof && !proof.error && good !== usual ? el('p', { textContent: `The app suggests ${sizeOf(good)}. A clip of five seconds took ${minutes(proof.seconds)}. ${memoryUsed(proof.mac)} Compare the pictures yourself first.` }) : null,
      usual && good === usual && !data.running ? el('p', { textContent: 'The size you have is the best one for this Mac.' }) : null,
      using ? el('div', { class: 'row' }, [el('span', { textContent: `New videos are filmed in ${sizeOf(using)}.` }), button('Go back to the usual size', () => use('full'), { class: 'quiet' })])
        : good && proof && !proof.error && good !== usual ? el('div', { class: 'row' }, [button(`Film new videos in ${sizeOf(good)}`, () => use(best))]) : null,
      error ? el('div', { class: 'row' }, [el('span', { class: 'warn', textContent: error }), button('Try it again', () => start('sizes'), { disabled: !!data.running })]) : null,
    ]);
  }

  // Videos that play go on playing: only what is different is drawn again.
  function draw(always = false) {
    top.replaceChildren(...next(), ...(failed ? [el('p', { class: 'warn', textContent: failed })] : []));
    const { running, ...rest } = data;
    const key = JSON.stringify([rest, saying, !!running]);
    if (!always && key === shown) return;
    shown = key;
    const copy = el('button', { type: 'button', textContent: 'Copy the results', onclick: async () => { await navigator.clipboard.writeText(asText(data)); copy.textContent = 'Copied'; } });
    list.replaceChildren(...data.tests.map(card), eyes(), sizes(), ...(data.tests.some((t) => t.after) || data.sizes.sizes ? [el('div', { class: 'row' }, [copy, el('span', { class: 'hint', textContent: 'Only the numbers and your words, to paste into the chat with Claude.' })])] : []));
  }

  box.replaceChildren(
    el('div', { class: 'between' }, [el('h2', { textContent: 'Three short tests' }), el('button', { type: 'button', class: 'quiet', textContent: 'Close', onclick: () => box.close() })]),
    hint('Each one makes the first scenes of a story in the new way, about 10 seconds, next to the beginning of your older video. No long video is made for it.'), top, list,
  );
  const look = async () => { try { data = await load(); if (saying === null) draw(); } catch (err) { failed = err.message; if (data) draw(); else top.replaceChildren(el('p', { class: 'warn', textContent: failed })); } };
  look();
  const again = setInterval(() => (box.open ? look() : clearInterval(again)), 2000);
  box.showModal();
}
