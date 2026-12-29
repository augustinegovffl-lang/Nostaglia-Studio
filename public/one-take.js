// A film in one take: first the pictures that it goes through, then five seconds at a time. Film them, look at them, decide, film the next
// five. There is always only one thing to press, and what it does is told right next to it. The work itself is in src/one-take.js.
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
  const smoothed = new Set(); // clips from before an update that were sent to be finished once more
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
    if (now.sceneId === 'smooth' && now.status === 'done') return 'Movement and sound are better now. Look at it once more.';
    if (/^aim/.test(now.sceneId) && now.status === 'done') return now.sceneId === 'aims' ? 'The pictures are there. Look at them before they are filmed.' : 'The new picture is there.';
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

  // Another first picture. Somebody who picked it out of several, or filmed from it before, has decided already.
  const choose = (able) => (project().compared?.chosen || project().shots[project().scenes[0].id]?.clip ? [] : [
    el('p', { class: 'hint' }, ['Not the right first picture? ', el('button', { type: 'button', class: 'text', textContent: 'Make another one', disabled: !able, onclick: () => startWork({ kind: 'picture', sceneId: project().scenes[0].id }) })]),
    versions(!able),
  ]);
  // The words and the one button for where the film stands.
  function next(t, done, able) {
    const button = (textContent, id, props = {}) => el('button', { type: 'button', textContent, disabled: !able, onclick: () => film(id), ...props });
    const main = { class: 'primary big' };
    const [last, coming] = [done.at(-1), t.parts.find((p) => p.id === t.next)];
    const pictures = (n) => (n === 1 ? 'the picture' : `the ${n} pictures`);
    const paint = (props = main) => button(`Paint ${pictures(t.unpainted)}`, 'aims', props);
    const painting = t.paintMinutes ? capital(minutes(t.paintMinutes)) : 'A few minutes';
    const time = `${t.minutes ? capital(minutes(t.minutes)) : 'A few minutes'}. The app watches every clip, and films it again when a stranger walks in, the place jumps or the clothes are wrong. That can take up to three times as long.`;
    // While they are painted, one after the other arrives below.
    const now = run()?.kind === 'take' && ['queued', 'running'].includes(run().status) ? run().sceneId : null;
    const arriving = /^aim/.test(now);
    if (!last && t.unpainted) return [
      el('h2', { textContent: arriving ? 'The app paints your film' : t.unpainted < t.parts.length ? 'Some pictures are still missing' : 'See your film before it is filmed' }),
      el('p', { textContent: arriving ? 'One picture after the other arrives below, each painted out of the one before. Nothing is filmed yet.'
        : t.unpainted < t.parts.length ? 'Each picture is painted out of the one before. So when one is new, those after it are painted again too.'
        : `You walk up to ${t.name ?? 'your hero'}, and it all happens in one take. First the app paints the picture that each part ends on, out of this one. You look at them, and only then something is filmed.` }),
      arriving ? null : el('div', { class: 'row' }, [paint()]),
      status,
      ...(arriving ? [] : [el('p', { class: 'hint', textContent: `${painting}. Nothing is filmed yet.` }), ...choose(able)]),
    ];
    if (!last) return [
      el('h2', { textContent: now && !arriving ? 'The first 5 seconds are being filmed' : t.way === 'near' ? 'Do you like the pictures?' : 'Film it in one take' }),
      el('p', { textContent: now && !arriving ? 'The camera walks from this picture to the first one below.' : t.way === 'near' ? `The film goes through them from top to bottom, without a cut.${t.hand ? ' Your hand with the can is laid on top at the end, so it isn\'t in them.' : ''} If one isn't right, press "Paint it again" next to it.`
        : `The whole film grows out of this one picture, five seconds at a time. So there is one place, one ${t.name ?? 'hero'} and no cut.${t.hand ? ' Your hand is laid on top at the end, so the AI can\'t change it.' : ''}` }),
      now && !arriving ? null : el('div', { class: 'row' }, [button(t.way === 'near' ? 'Good, film the first 5 seconds' : 'Film the first 5 seconds', coming.id, main)]),
      status,
      el('p', { class: 'hint', textContent: `${time} Then you look at it and decide.` }),
      ...(t.way === 'near' ? [] : choose(able)),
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
    // Filming the rest by itself goes through pictures that somebody has looked at.
    const first = t.goOn && t.unpainted > 0;
    return [
      el('h2', { textContent: `${done.length * 5} seconds of your film` }),
      note ?? el('p', { textContent: last.unchecked ? `Look at it, above all at ${name}'s clothes, because the app could not check them. Is it good?` : 'Look at it. Is it good?' }),
      el('div', { class: 'row' }, note ? [again(main), first ? paint({}) : button(`I like it, film the ${t.goOn ? 'rest' : 'next 5 seconds'}`, coming.id)]
        : [first ? paint() : button(`Good, film the ${t.goOn ? 'rest' : 'next 5 seconds'}`, coming.id, main), again()]),
      status,
      el('p', { class: 'hint', textContent: first ? `${painting}. You look at ${t.unpainted === 1 ? 'it' : 'them'}, and then the rest is filmed.` : `Next: ${coming.text}` }),
      el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: t.goOn, onchange: (e) => change({ goOn: e.target.checked }) }), 'Film the rest by itself, and only stop when something looks wrong']),
      el('p', { class: 'hint' }, ['Long enough already? ', button('Finish it here', 'finish', { class: 'text' })]),
    ];
  }

  // One part of the story: what happens in it, and its versions once it is filmed.
  // again: whether it can be filmed again from here. For the newest part there is a button at the top.
  function row(t, part, able, filming, again) {
    const open = writing?.id === part.id;
    const quiet = (textContent, onclick, props = {}) => el('button', { type: 'button', class: 'text', textContent, disabled: !able, onclick, ...props });
    // ‹ Version 1 of 2 ›
    const through = (list, now, what, pick) => {
      const at = list.indexOf(now);
      const step = (textContent, label, to) => el('button', { type: 'button', class: 'quiet', textContent, 'aria-label': label, disabled: !able || !list[to], onclick: safely(() => pick(list[to])) });
      return list.length > 1 ? [step('‹', `Earlier ${what}`, at - 1), el('span', { class: 'hint', textContent: `${capital(what)} ${at + 1} of ${list.length}` }), step('›', `Later ${what}`, at + 1)] : [];
    };
    const { aim } = part;
    return el('li', { class: filming ? 'filming' : part.clip ? 'filmed' : '' }, [
      el('div', {}, [el('strong', { textContent: part.title }), el('span', { class: 'hint', textContent: filming ? `${filming === 'picture' ? 'Painting' : 'Filming'} now` : part.clip ? 'Filmed' : part.id === t.next && !t.unpainted ? 'Next' : aim ? (aim.missed ? 'Not right yet' : 'Painted') : '' })]),
      aim ? el('a', { class: 'aim', href: aim.url, target: '_blank', rel: 'noopener' }, [el('img', { src: aim.url, alt: `The picture that "${part.title}" ends on`, loading: 'lazy' })]) : null,
      ...(open ? words(part) : [
        el('p', { textContent: part.text }),
        part.old ? el('p', { class: 'warn', textContent: 'These words are newer than the clip. Film this part again to see them.' })
          : aim?.newer ? el('p', { class: 'warn', textContent: 'This picture is newer than the clip. Film this part again to see it.' }) : null,
        aim?.plain ? el('p', { class: 'hint', textContent: `No painting came out right here, ${aim.missed ? 'so the clip ends the way the AI likes' : 'so this is the first picture from close by, a little softer'}. You can try it again.` }) : null,
        el('div', { class: 'row tight' }, [
          again ? quiet('Film again', () => film(part.id)) : null,
          part.paints && aim ? quiet('Paint it again', () => film(`aim-${part.id}`)) : null,
          quiet('Change what happens', () => { writing = { id: part.id, text: part.text }; draw(); box.querySelector('textarea')?.focus(); }),
        ]),
        el('div', { class: 'row tight' }, [
          ...through(aim?.versions ?? [], aim?.id, 'picture', (to) => send({ id: part.id, aim: to })),
          ...through(part.versions, part.file, 'clip', async (to) => {
            await send({ id: part.id, file: to });
            if (project().oneTake.parts.filter((p) => p.clip).length > 1) await startWork({ kind: 'take', sceneId: 'join' });
          }),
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

  // The other way to tell it, and what was filmed in it before.
  function others(t, able) {
    const name = t.name ?? 'your hero';
    const say = t.way === 'comes' ? `There is a better way to film this now: you walk up, and ${name} stays in place.` : t.other ? `The film from before, in which ${name} comes over to you, is still here.` : null;
    return say && el('p', { class: 'hint' }, [`${say} `, el('button', { type: 'button', class: 'text', textContent: 'Show it', disabled: !able, onclick: () => change({ way: t.way === 'comes' ? 'near' : 'comes' }) })]);
  }

  // Which part is worked on right now, and what is made for it.
  const working = (busy) => { const now = run(); return busy && now?.kind === 'take' ? { id: now.workingOn?.sceneId ?? now.sceneId, what: now.workingOn?.what ?? 'clip' } : null; };
  function draw() {
    const t = project().oneTake;
    const busy = ['queued', 'running'].includes(run()?.status);
    const [able, at] = [!busy && canMake(), working(busy)];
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
          el('ol', { class: 'story' }, t.parts.map((p) => row(t, p, able, at?.id === p.id && at.what, p.clip && (t.finished || p !== done.at(-1))))),
          done.length > 1 ? el('p', { class: 'hint', textContent: 'Every part goes on from the last picture of the one before. So when you film one again, those after it are filmed again too.' }) : null,
          others(t, able),
        ]),
      ]),
    );
  }

  return {
    refresh(busy) {
      const p = project();
      const t = p.meeting?.on ? null : p.oneTake; // the newer way has a panel of its own, see meeting-page.js
      const arrives = !!t && box.hidden && open === p.id; // its first picture was made just now
      open = p.id;
      box.hidden = !t;
      if (!t) { shown = ''; return; }
      // Clips from before an update get their smooth movement and their sound when the video is opened. A finished film stays as it is.
      const rough = t.rough && !t.finished && !busy && canMake() && JSON.stringify([p.id, t.parts.map((x) => x.file)]);
      if (rough && !smoothed.has(rough)) { smoothed.add(rough); startWork({ kind: 'take', sceneId: 'smooth' }); }
      status.textContent = news(busy);
      status.hidden = !status.textContent;
      const now = JSON.stringify([p.id, t, busy, busy && [run().kind, working(busy)], canMake()]);
      if (now === shown) return;
      if (!shown.startsWith(`["${p.id}"`)) writing = null;
      shown = now;
      draw();
      if (arrives) box.scrollIntoView({ block: 'start' });
    },
  };
}
