// The first scene of a gaming nostalgia video, seen through the viewer's own eyes: a rough 3D film for the movement, five painted pictures
// for the look, both together as a first look in motion, somebody who says yes to them, and then the film. There is always only one thing to
// press next. The work itself is in src/encounter/film.js.
import { el, staysOpen } from './dom.js';

const capital = (t) => t[0].toUpperCase() + t.slice(1);
const minutes = (n) => (n < 1.5 ? 'about a minute' : `about ${Math.round(n)} minutes`);

//   project()                    the open video. Its meeting is made by describeMeeting in src/encounter/film.js.
//   run()                        the work on it, if there is any
//   fileName, api, base, safely, take, flush, startWork, canMake   as in app.js
//   spoken()                     what is known about ElevenLabs: { connected }
export function meetingPanel(box, { project, run, fileName, api, base, safely, take, flush, startWork, canMake, spoken }) {
  let shown = ''; // what the panel was drawn from
  let screen = null; // the player, which goes on playing while the rest is drawn again
  let writing = null; // what somebody is typing: { what, text }
  let recorder = null;
  let open = null;
  const status = el('p', { class: 'now', role: 'status' });

  const work = (step) => { writing = null; return startWork({ kind: 'meeting', sceneId: step }); };
  const send = async (body) => { await flush(); take(await api(`${base()}/meeting`, { method: 'PUT', body })); };
  const change = safely(send);

  // What the app is doing right now, and why it stopped, stands above the panel already.
  const news = (busy) => (!busy && run()?.kind === 'meeting' && run().status === 'stopped' ? 'You stopped it. What is there already is safe, and the button goes on from there.' : '');
  const step = (busy) => (busy && run()?.kind === 'meeting' ? run().sceneId : null);

  // What there is to look at: the newest film, the piece of it that was just filmed, the paintings on the moving 3D film, the rough film,
  // or the first picture of the video.
  function shownNow(m) {
    if (m.first && (!m.take || !m.take.same)) return { ...m.first, mute: true, says: `The first ${Math.round(m.first.seconds)} seconds, just filmed. The rest and the sound follow.` };
    if (m.take) return { ...m.take, says: `Your film, ${Math.round(m.take.seconds)} seconds` };
    if (m.moving) return { ...m.moving, mute: true, says: 'A first look at it in motion: your pictures on the 3D film. The video AI makes it real from here.' };
    if (m.rough) return { ...m.rough, mute: true, says: 'Rough 3D film, only for the movement. Not the final look.' };
    const picture = project().oneTake?.picture;
    return picture ? { url: picture, still: true, says: 'The first picture of this video' } : null;
  }
  function player(now) {
    if (!now) { screen = null; return null; }
    if (screen?.dataset.src === now.url) return screen;
    screen = now.still ? el('img', { src: now.url, alt: now.says }) : el('video', { src: now.url, controls: true, playsInline: true, preload: 'metadata', loop: !!now.mute, muted: !!now.mute });
    screen.dataset.src = now.url;
    return screen;
  }

  // ‹ 1 of 2 ›
  function through(list, now, what, able, pick) {
    const at = list.indexOf(now);
    const go = (textContent, label, to) => el('button', { type: 'button', class: 'quiet', textContent, 'aria-label': label, disabled: !able || !list[to], onclick: safely(() => pick(list[to])) });
    return list.length > 1 ? el('div', { class: 'row tight' }, [go('‹', `Earlier ${what}`, at - 1), el('span', { class: 'hint', textContent: `${at + 1} of ${list.length}` }), go('›', `Later ${what}`, at + 1)]) : null;
  }

  // fixed: from an earlier 3D film, so a new one wouldn't fit to the others.
  function picture(p, able, painting, fixed) {
    return el('li', { class: painting ? 'painting' : '' }, [
      p.url ? el('a', { href: p.url, target: '_blank', rel: 'noopener' }, [el('img', { src: p.url, alt: `${p.title}, at second ${Math.round(p.second)}`, loading: 'lazy' })]) : el('div', { class: 'empty', textContent: painting ? 'Painting' : '' }),
      el('strong', { textContent: p.title }),
      el('span', { class: 'hint', textContent: painting && p.url ? 'Painting a new one' : `Second ${Math.round(p.second)}` }),
      p.without ? el('span', { class: 'hint', textContent: `Your picture of ${p.without} was not used here. Paint it again to use it.` }) : null,
      p.moved ? el('span', { class: 'hint', textContent: 'The view may have moved here. Look closely.' }) : null,
      p.url && !fixed ? el('button', { type: 'button', class: 'text', textContent: 'Paint it again', disabled: !able || !p.ready, onclick: () => work(`again-${p.id}`) }) : null,
      through(p.versions, p.now, 'picture', able, (version) => send({ picture: { id: p.id, version } })),
    ]);
  }

  // ---------- Who says the words ----------
  async function record(button) {
    if (recorder) return recorder.stop();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      throw new Error('The browser is not allowed to use the microphone. Allow it for this page, then try again.');
    }
    const [url, { id }, chunks] = [`${base()}/meeting/voice`, project(), []];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = safely(async () => {
      const type = recorder.mimeType || 'audio/mp4';
      recorder = null;
      stream.getTracks().forEach((t) => t.stop());
      button.classList.remove('recording');
      button.textContent = 'Record again';
      const saved = await api(url, { method: 'POST', raw: new Blob(chunks, { type }), type });
      if (project()?.id === id) take(saved);
    });
    recorder.start();
    button.classList.add('recording');
    button.textContent = 'Stop recording';
  }
  function voices(m, able) {
    const choice = (who, title, about) => el('label', { class: 'tick' }, [el('input', { type: 'radio', name: 'meeting-voice', checked: m.voice.who === who, disabled: !able, onchange: () => change({ who }) }), el('span', {}, [title, about ? el('span', { class: 'hint', textContent: ` ${about}` }) : null])]);
    const talk = el('button', { type: 'button', textContent: m.voice.who === 'own' ? 'Record again' : 'Record my voice', disabled: !able });
    talk.onclick = safely(() => record(talk));
    const words = writing?.what === 'line' ? writing.text : m.line;
    return el('fieldset', { class: 'voices' }, [
      el('legend', { textContent: 'What do you say, and who says it?' }),
      el('input', { type: 'text', value: words, maxLength: 80, 'aria-label': 'What you say', disabled: !able, oninput: (e) => { writing = { what: 'line', text: e.target.value }; }, onchange: (e) => { writing = null; change({ line: e.target.value }); } }),
      choice('none', 'Nobody yet.', 'You hear your steps, the wind and the engine.'),
      spoken()?.connected ? choice('sean', 'Sean, the emotional voice.', `Takes about ${m.voice.letters} of the credits that are included in your ElevenLabs plan. It costs nothing extra.`) : null,
      el('div', { class: 'row' }, [m.voice.own || m.voice.who === 'own' ? choice('own', 'My own voice.', '') : null, talk]),
      m.voice.url ? el('audio', { src: m.voice.url, controls: true, preload: 'metadata' }) : null,
      m.unspoken && m.voice.who === 'sean' ? el('p', { class: 'warn', textContent: `Sean could not say it: ${m.unspoken}.` }) : null,
    ]);
  }

  // ---------- What is shown for where it stands ----------
  // Gives { top, beside, below }: above everything, beside the film, and under it. There is one main button.
  function parts(m, able, at) {
    const name = m.name ?? 'your hero';
    const button = (textContent, id, props = {}) => el('button', { type: 'button', textContent, disabled: !able, onclick: () => work(id), ...props });
    const row = (...list) => el('div', { class: 'row' }, list);
    const say = (textContent) => el('p', { textContent });
    const hint = (textContent) => el('p', { class: 'hint', textContent });
    const head = (textContent) => el('h2', { textContent });
    const main = { class: 'primary big' };
    const paints = at === 'paint' || at?.startsWith('again-');
    const all = m.missing === m.pictures.length;
    const way = m.ways.find((w) => w.id === m.way);
    const other = m.ways.find((w) => w.id === (m.way === 'real' ? 'depth' : 'real'));
    const alone = m.way === 'stage'; // the 3D film with the pictures on it, without the video AI
    const turn = (id) => safely(async () => { await send({ way: id }); await work('film'); });
    const link = (textContent, id) => el('button', { type: 'button', class: 'text', textContent, disabled: !able, onclick: turn(id) });
    const withAI = (props = {}) => el('button', { type: 'button', textContent: 'Film it with the video AI', disabled: !able, onclick: turn('real'), ...props });
    const fetches = (w) => (w.have ? '' : ` The first time, the app fetches the free add-on that you allowed (${w.megabytes} MB).`);
    const time = m.minutes.film ? `${capital(minutes(m.minutes.film))}.` : 'The first time on this Mac nobody knows exactly how long it takes. My guess is 15 to 25 minutes.';
    const painting = paints ? run()?.workingOn?.sceneId ?? null : null;
    const pictures = (title) => (m.pictures.some((p) => p.url) || painting
      ? [title && el('h3', { textContent: title }), el('ol', { class: 'five' }, m.pictures.map((p) => picture(p, able, painting === p.id, !!m.better))), !at && stages(m, able), !paints && !m.missing && !m.better && wish(m, able)] : [!at && stages(m, able)]);
    const rough = m.rough && hint('The rough 3D film shows how you move and what happens. It is not how it will look.');

    if (paints && m.rough && !m.missing && !painting) return {
      top: [head('Your five pictures are painted'), say(`Now the app lays them onto the moving 3D film, so that you can see them in motion.${staysOpen(' Keep this page open.')}`), ...pictures()], beside: [rough],
    };
    if (paints) return m.rough
      ? { top: [head('The app paints five moments of it'), say('They show how everything will really look. Nothing is filmed yet.'), ...pictures()], beside: [rough] }
      : { top: [head('First a rough film, for the movement'), say(`The app draws how you walk up to ${name}, in simple 3D. Then it paints how it will really look.`)] };
    if (at === 'film') return { top: [head('Your 8 seconds are being filmed'), say('The video AI follows the rough film, step by step, and makes it look like your pictures. Meanwhile you can choose who says the words.')], beside: [voices(m, canMake())], below: pictures('Your pictures') };
    if (m.missing) return {
      top: [
        head(all ? 'The first 8 seconds, through your own eyes' : m.missing === 1 ? 'One picture is still missing' : `${m.missing} pictures are still missing`),
        all && say(`You walk through the hills with empty hands and glance at your shoes. You look up, and there is ${name} in the ${m.vehicle}. You slow down, stop and quietly say "${m.line}"`),
        row(button(all ? 'Paint the 5 pictures' : m.missing === 1 ? 'Paint the missing picture' : `Paint the ${m.missing} missing pictures`, 'paint', main)),
        status,
        hint(`${m.minutes.paint ? capital(minutes(m.minutes.paint)) : 'A few minutes'}. ${m.rough ? '' : `The app first draws a rough 3D film for the movement${staysOpen(', so keep this page open')}. `}Nothing is filmed yet.`),
        ...pictures(),
      ],
      beside: [rough],
    };
    // Those with their own character or vehicle in them stand beside the originals further up, and nothing moves before their yes, see approval-page.js.
    const asked = (project().asks ?? []).length;
    const film = (props) => button(m.begun ? 'Go on filming' : alone ? (m.take ? 'Make it again' : 'Make it') : m.take ? 'Film it again' : 'Good, film the 8 seconds', 'film', props);
    if (!m.take) return {
      top: [
        head('Do you like the five pictures?'),
        asked ? say(`This is how it will look. ${asked === 1 ? 'One of them waits' : `${asked} of them wait`} for your yes: further up on this page you see ${asked === 1 ? 'it' : 'them'} beside your own pictures. After that the app lays all five onto the moving 3D film, so that you can see them in motion.`) : say(`This is how it will look. ${m.moving ? 'Below them you see them in motion, as a first look. ' : ''}${m.better ? '' : 'If one isn\'t right, press "Paint it again" below it.'}`),
        ...pictures(),
        ...(asked ? [status] : [row(film(main)), status, hint(`${time}${fetches(way)} Leave the Mac on, and close other big apps.`)]),
        asked ? null : alone ? el('p', { class: 'hint' }, ['This makes the first look with sound, without the video AI. Or ', link('film it with the video AI', 'real'), ' right away.'])
          : m.moving && !m.begun && el('p', { class: 'hint' }, ['Can\'t wait? ', link('Get the first look with sound', 'stage'), ' in about two minutes, without the video AI. You can film it afterwards.']),
      ],
      beside: [voices(m, able)],
    };
    const tired = m.take.same && m.tries >= m.most;
    return {
      beside: [
        head('Your first 8 seconds'),
        say('Look at them with sound. Does it feel as if you were there?'),
        row(el('a', { class: 'button primary big', href: m.take.url, download: fileName(', first 8 seconds'), textContent: 'Save these 8 seconds' }), alone && m.take.same ? withAI({ class: 'primary' }) : film(m.take.same ? {} : { class: 'primary' }), alone && !m.take.same ? withAI() : null),
        through(m.takes, m.take.id, 'film', able, (id) => send({ take: id })),
        status,
        !m.take.same ? say(`Your pictures are newer than this film. ${alone ? 'Make' : 'Film'} it again to see them in it.`) : tired && !alone && say(`It was filmed ${m.tries} times in this way. I would try the other one now.`),
        alone
          ? hint(`This is your pictures on the moving 3D film, without the video AI. The video AI goes over it and makes hands, face and grass more real. ${time}${fetches(other)}`)
          : el('p', { class: 'hint' }, [`${time} There is another way, in which the AI follows ${other.title} instead of ${way.title}.${fetches(other)} `, link('Film it that way', other.id),
            ' Or without the video AI: your pictures on the moving 3D film, with sound, in about two minutes. ', link('Make that one', 'stage')]),
        voices(m, able),
        !m.take.heard && row(button('Put these words in', 'sound', { class: 'primary' })),
      ],
      below: pictures('The pictures for it'),
    };
  }

  // An update can bring a better 3D film. The pictures that are there stay until somebody wants new ones, and they can come back after that.
  function stages(m, able) {
    const go = (textContent, stage, then) => el('button', { type: 'button', class: 'text', textContent, disabled: !able, onclick: safely(async () => { await send({ stage }); if (then) await work(then); }) });
    if (m.better === 'painted') return el('p', { class: 'hint' }, ['There are newer pictures too, from a better 3D film. ', go('Show them', 'newest')]);
    if (m.better) return el('p', { class: 'hint' }, ['The app has a better 3D film now than the one these were painted from. ', go('Paint the 5 pictures anew', 'newest', 'paint'), ' if you want them to look different. These stay here too.']);
    return m.before ? el('p', { class: 'hint' }, ['The pictures from the 3D film before are still here. ', go('Show them', 'before')]) : null;
  }

  function wish(m, able) {
    const words = writing?.what === 'note' ? writing.text : m.note;
    return el('div', { class: 'wish' }, [
      el('label', {}, ['Should something look different?', el('input', { type: 'text', maxLength: 240, value: words, placeholder: 'For example: his stubble is lighter', disabled: !able, oninput: (e) => { writing = { what: 'note', text: e.target.value }; } })]),
      el('button', { type: 'button', textContent: 'Paint it like that', disabled: !able, onclick: safely(async (e) => {
        const text = e.target.closest('.wish').querySelector('input').value.trim();
        writing = null;
        await send({ note: text });
        // Only the pictures that this has to do with are new. Without the wish, the ones from before are back.
        if (project().meeting.missing) await work('paint');
      }) }),
      m.note ? el('p', { class: 'hint', textContent: 'Your wish counts for every picture in which it can be seen. Empty the box and press the button to get the ones from before back.' }) : null,
    ]);
  }

  function draw() {
    const m = project().meeting;
    const busy = ['queued', 'running'].includes(run()?.status);
    const able = !busy && canMake();
    const at = step(busy);
    if (!m.on) {
      box.replaceChildren(el('p', { class: 'hint' }, ['There is a new way to make this: you walk up yourself, with your own hands and feet, and speak. ', el('button', { type: 'button', class: 'text', textContent: 'Show it', disabled: !able, onclick: () => change({ off: false }) })]));
      return;
    }
    const now = shownNow(m);
    const video = player(now);
    const { top = [], beside = [], below = [] } = parts(m, able, at);
    box.replaceChildren(
      ...top.filter(Boolean),
      video ? el('div', { class: 'takes' }, [
        el('div', { class: 'screen' }, [video, el('p', { class: 'hint', textContent: now.says })]),
        el('div', {}, beside.filter(Boolean)),
      ]) : '',
      ...(video ? [] : beside.filter(Boolean)),
      ...below.filter(Boolean),
      el('details', {}, [
        el('summary', { textContent: 'How the story goes on' }),
        el('ol', { class: 'story' }, m.beats.map((b) => el('li', { class: b.filmed ? 'filmed' : '' }, [el('p', { textContent: b.text })]))),
        el('p', { class: 'hint', textContent: 'For now the app only makes the first three. The rest follows when you like how these 8 seconds feel.' }),
      ]),
      project().oneTake ? el('p', { class: 'hint' }, ['What was made in the older way is still here. ', el('button', { type: 'button', class: 'text', textContent: 'Show it', disabled: !able, onclick: () => change({ off: true }) })]) : '',
    );
  }

  return {
    refresh(busy) {
      const p = project();
      const m = p.meeting;
      box.hidden = !m;
      if (!m) { shown = ''; open = p.id; return; }
      status.textContent = news(busy);
      status.hidden = !status.textContent;
      const now = JSON.stringify([p.id, m, p.asks?.length, busy, step(busy), busy && run().workingOn, canMake(), spoken()?.connected]);
      if (now === shown || recorder) return;
      if (open !== p.id) writing = null;
      open = p.id;
      // Somebody who is typing keeps the box.
      if (writing && box.contains(document.activeElement) && document.activeElement.matches('input[type=text]') && shown) return;
      shown = now;
      draw();
    },
  };
}
