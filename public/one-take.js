// A film in one take, five seconds at a time: film them, look at them, decide, film the next five. There is always only one thing to
// press, and what it does is told right next to it. The work itself is in src/one-take.js.
import { el } from './dom.js';

//   project()                    the open video. Its oneTake is made by describeTake in src/one-take.js.
//   run()                        the work on it, if there is any
//   versions(busy)               the buttons to go through the first pictures, or null when there is only one
//   fileName, api, base, safely, take, flush, startWork, canMake   as in app.js
export function takePanel(box, { project, run, versions, fileName, api, base, safely, take, flush, startWork, canMake }) {
  let shown = ''; // what the panel was drawn from
  let writing = null; // { id, text } while somebody writes what should happen in a part
  let screen = null; // the player, which goes on playing while the rest is drawn again
  let open = null; // the video that the page showed last
  const smoothed = new Set(); // clips from before an update that were sent to be made smooth
  const status = el('p', { class: 'now', role: 'status' });

  const film = (id) => { writing = null; return startWork({ kind: 'take', sceneId: id }); };
  const send = async (body) => { await flush(); take(await api(`${base()}/take`, { method: 'PUT', body })); };
  const change = safely(send);

  const minutes = (n) => (n < 1.5 ? 'about a minute' : `about ${Math.round(n)} minutes`);
  const capital = (t) => t[0].toUpperCase() + t.slice(1);
  // What the app is doing right now, or why it stopped.
  function news(busy) {
    const now = run();
    if (busy) return [now.step, now.secondsLeft && now.kind === 'take' && `${minutes(now.secondsLeft / 60)} left`].filter(Boolean).join(', ').concat('.').replace(/\.+$/, '.');
    if (now?.kind !== 'take') return '';
    if (now.sceneId === 'smooth' && now.status === 'done') return 'The movement is smooth now. Look at it once more.';
    return { failed: `It stopped: ${now.error} Everything filmed before is safe. Press the button to try again.`, stopped: 'You stopped it. Everything filmed before is safe.' }[now.status] ?? '';
  }

  // What is there so far, or the picture that everything starts from.
  const newest = (t, done) => (done.length ? t.film?.url ?? done.at(-1).clip : null);
  function player(t, done) {
    const src = newest(t, done) ?? t.picture;
    if (screen?.dataset.src === src) return screen;
    screen = done.length ? el('video', { src, poster: t.picture, controls: true, playsInline: true, preload: 'metadata' }) : el('img', { src, alt: 'The first picture of the film' });
    screen.dataset.src = src;
    return screen;
  }

  // The words and the one button for where the film stands.
  function next(t, done, able) {
    const button = (textContent, id, props = {}) => el('button', { type: 'button', textContent, disabled: !able, onclick: () => film(id), ...props });
    const main = { class: 'primary big' };
    const [last, coming] = [done.at(-1), t.parts.find((p) => p.id === t.next)];
    const time = `${t.minutes ? capital(minutes(t.minutes)) : 'A few minutes'}. The app watches every clip, and films it again when a stranger walks in, the place jumps or the clothes are wrong. That can take up to three times as long.`;
    if (!last) return [
      el('h2', { textContent: 'Film it in one take' }),
      el('p', { textContent: `The whole film grows out of this one picture, five seconds at a time. So there is one place, one ${t.name ?? 'hero'} and no cut.${t.hand ? ' Your hand is laid on top at the end, so the AI can\'t change it.' : ''}` }),
      el('div', { class: 'row' }, [button('Film the first 5 seconds', coming.id, main)]),
      status,
      el('p', { class: 'hint', textContent: `${time} Then you look at it and decide.` }),
      // Somebody who picked it out of several, or filmed from it before, has decided already.
      ...(project().compared?.chosen || project().shots[project().scenes[0].id]?.clip ? [] : [
        el('p', { class: 'hint' }, ['Not the right picture? ', button('Make another one', null, { class: 'text', onclick: () => startWork({ kind: 'picture', sceneId: project().scenes[0].id }) })]),
        versions(!able),
      ]),
    ];
    const again = (props) => button(done.length > 1 ? 'Film the newest part again' : 'Film it again', last.id, props);
    const name = t.name ?? 'your hero';
    const note = last.note ? el('p', { class: 'warn', textContent: `The app isn't happy with the newest part. ${last.note}` })
      : last.undressed ? el('p', { textContent: `Is it good? One thing is new: at the start nobody can see all of ${name}'s clothes, so the AI had to guess them. Film it again, and ${name} wears the ones from your pictures.` }) : null;
    if (t.finished) return [
      el('h2', { textContent: coming ? 'Want it longer?' : 'Every part is filmed' }),
      el('p', { textContent: coming ? `Next: ${coming.text}` : 'You can still film a part again.' }),
      coming ? el('div', { class: 'row' }, [button('Film the next 5 seconds', coming.id)]) : null,
      status,
    ];
    if (!coming) return [
      el('h2', { textContent: 'All parts are there' }),
      note ?? el('p', { textContent: 'Look at it once more. If you like it, the app finishes it.' }),
      el('div', { class: 'row' }, [button('Finish the film', 'finish', main), again()]),
      status,
    ];
    return [
      el('h2', { textContent: `${done.length * 5} seconds of your film` }),
      note ?? el('p', { textContent: last.unchecked ? `Look at it, above all at ${name}'s clothes, because the app could not check them. Is it good?` : 'Look at it. Is it good?' }),
      el('div', { class: 'row' }, note ? [again(main), button('I like it, film the next 5 seconds', coming.id)] : [button('Good, film the next 5 seconds', coming.id, main), again()]),
      status,
      el('p', { class: 'hint', textContent: `Next: ${coming.text}` }),
      el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: t.goOn, onchange: (e) => change({ goOn: e.target.checked }) }), 'Film the rest by itself, and only stop when something looks wrong']),
      el('p', { class: 'hint' }, ['Long enough already? ', button('Finish it here', 'finish', { class: 'text' })]),
    ];
  }

  // One part of the story: what happens in it, and its versions once it is filmed.
  // again: whether it can be filmed again from here. For the newest part there is a button at the top.
  function row(t, part, able, filming, again) {
    const at = part.versions.indexOf(part.file);
    const open = writing?.id === part.id;
    const quiet = (textContent, onclick, props = {}) => el('button', { type: 'button', class: 'text', textContent, disabled: !able, onclick, ...props });
    const version = (i) => safely(async () => {
      await send({ id: part.id, file: part.versions[i] });
      if (project().oneTake.parts.filter((p) => p.clip).length > 1) await startWork({ kind: 'take', sceneId: 'join' });
    });
    return el('li', { class: filming ? 'filming' : part.clip ? 'filmed' : '' }, [
      el('div', {}, [el('strong', { textContent: part.title }), el('span', { class: 'hint', textContent: filming ? 'Filming now' : part.clip ? 'Filmed' : part.id === t.next ? 'Next' : '' })]),
      ...(open ? words(part) : [
        el('p', { textContent: part.text }),
        part.old ? el('p', { class: 'warn', textContent: 'These words are newer than the clip. Film this part again to see them.' }) : null,
        el('div', { class: 'row tight' }, [
          again ? quiet('Film again', () => film(part.id)) : null,
          quiet('Change what happens', () => { writing = { id: part.id, text: part.text }; draw(); box.querySelector('textarea')?.focus(); }),
          ...(part.versions.length > 1 ? [
            el('button', { type: 'button', class: 'quiet', textContent: '‹', 'aria-label': 'Earlier version', disabled: !able || at < 1, onclick: version(at - 1) }),
            el('span', { class: 'hint', textContent: `Version ${at + 1} of ${part.versions.length}` }),
            el('button', { type: 'button', class: 'quiet', textContent: '›', 'aria-label': 'Later version', disabled: !able || at === part.versions.length - 1, onclick: version(at + 1) }),
          ] : []),
        ]),
      ]),
    ]);
  }
  function words(part) {
    const save = (say) => safely(async () => { await send({ id: part.id, say }); writing = null; draw(); });
    return [
      el('textarea', { rows: 3, maxLength: 400, value: writing.text, 'aria-label': 'What happens in these five seconds', oninput: (e) => { writing.text = e.target.value; } }),
      el('p', { class: 'hint', textContent: 'Say what the character does. One or two small movements work best in five seconds.' }),
      el('div', { class: 'row' }, [
        el('button', { type: 'button', textContent: 'Use my words', onclick: () => save(writing.text)() }),
        part.own ? el('button', { type: 'button', textContent: 'Back to the app\'s idea', onclick: save('') }) : null,
        el('button', { type: 'button', class: 'quiet', textContent: 'Cancel', onclick: () => { writing = null; draw(); } }),
      ]),
    ];
  }

  function draw() {
    const t = project().oneTake;
    const now = run();
    const busy = ['queued', 'running'].includes(now?.status);
    const able = !busy && canMake();
    const done = t.parts.filter((p) => p.clip);
    box.replaceChildren(
      el('div', { class: t.finished ? '' : 'takes' }, [
        // The finished film is right above, with its own button to save it.
        t.finished ? null : el('div', { class: 'screen' }, [
          player(t, done),
          done.length ? el('p', { class: 'hint' }, [el('a', { class: 'text', href: newest(t, done), download: fileName(`, ${done.length * 5} seconds`), textContent: `Save ${done.length > 1 ? 'these' : 'the first'} ${done.length * 5} seconds` })]) : null,
        ]),
        el('div', {}, [
          ...next(t, done, able).filter(Boolean),
          el('h3', { textContent: 'What happens' }),
          el('ol', { class: 'story' }, t.parts.map((p) => row(t, p, able, busy && now.kind === 'take' && now.sceneId === p.id, p.clip && (t.finished || p !== done.at(-1))))),
          done.length > 1 ? el('p', { class: 'hint', textContent: 'Every part goes on from the last picture of the one before. So when you film one again, those after it are filmed again too.' }) : null,
        ]),
      ]),
    );
  }

  return {
    refresh(busy) {
      const p = project();
      const t = p.oneTake;
      const arrives = !!t && box.hidden && open === p.id; // its first picture was made just now
      open = p.id;
      box.hidden = !t;
      if (!t) { shown = ''; return; }
      // Clips from before the app could do that get their smooth movement when the video is opened. A finished film stays as it is.
      const rough = t.rough && !t.finished && !busy && canMake() && JSON.stringify([p.id, t.parts.map((x) => x.file)]);
      if (rough && !smoothed.has(rough)) { smoothed.add(rough); startWork({ kind: 'take', sceneId: 'smooth' }); }
      status.textContent = news(busy);
      status.hidden = !status.textContent;
      const now = JSON.stringify([p.id, t, busy, busy && [run().kind, run().sceneId], canMake()]);
      if (now === shown) return;
      if (!shown.startsWith(`["${p.id}"`)) writing = null;
      shown = now;
      draw();
      if (arrives) box.scrollIntoView({ block: 'start' });
    },
  };
}
