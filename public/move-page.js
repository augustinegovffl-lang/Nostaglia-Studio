// The window "Animate something": how something is made to move, what each model can really do, the movements to choose from, and the first test of movement.
import { el, madeBy } from './dom.js';
import { TEST_BEFORE } from './older.js';
import { badge, button, hint, long, part, size, upper } from './pilot-parts.js';
import { zoomable } from './zoom.js';

const YES = { yes: ['Yes', ''], partly: ['Partly', 'open'], no: ['No', 'wrong'] };
const s = (n) => `${Number(n.toFixed(1))} s`;
const share = (v) => `${Math.round(v * 100)} of 100`;
const followed = (v) => (v >= 0.7 ? 'Followed' : v >= 0.4 ? 'Followed in part' : 'Not followed');

// What was read out of somebody's video, in sentences.
export function readAs(m) {
  const f = m.found;
  if (!f) return [];
  const h = f.head;
  const list = [];
  if (h) {
    for (const x of h.moves) list.push(`${s(x.from)} to ${s(x.to)}: ${x.what === 'walks' ? `walks${h.walked === null ? '' : ` ${x.by} m`}` : `${x.what} by ${Math.abs(Math.round(x.by))} degrees`}, fastest after ${s(x.speedsUp)}, slowing down for ${s(x.slowsDown)}.`);
    if (h.sinks > 5) list.push(`The eyes sink by ${h.sinks} cm on the way.`);
    if (h.rests.length) list.push(`Rests: ${h.rests.map((r) => `${s(r.from)} to ${s(r.to)}`).join(', ')}.`);
  } else {
    list.push(f.closer > 1.05 ? `Everything gets ${f.closer} times as large, so the camera goes closer.` : f.closer < 0.95 ? 'The camera moves back.' : 'The camera hardly goes closer or back.');
    if (f.widest > 4) list.push(`The view turns ${f.widest} degrees from side to side.`);
    if (f.pauses.length) list.push(`Rests: ${f.pauses.map((r) => `${s(r.from)} to ${s(r.to)}`).join(', ')}.`);
  }
  if (m.steps?.perSecond) list.push(`${m.steps.perSecond} steps a second.`);
  if (f.beats.length) list.push(`Something moves by itself at ${f.beats.map((b) => s(b.at)).join(', ')}.`);
  list.push(f.cuts.length ? `Cuts at ${f.cuts.map(s).join(', ')}.` : 'No cut: one single take.');
  list.push(f.face ? 'A face was found in some of its pictures.' : 'No real face was found in it.');
  list.push(f.sounds ? `${f.sounds.many} sounds begin suddenly, ${f.sounds.together} of them together with something that is seen.` : 'No sudden sound was found, or the file has no sound.');
  return list;
}

// api(url, options), scenes(guide): opens a new video in the scene editor, with a movement when there is one. own(): opens a new scene for the person's own files. open(id): opens a video.
export function moveWindow(box, { api, scenes, own, open: openVideo }) {
  let data = null;
  let timer = null;
  let open = null; // the movement that is unfolded
  const failed = el('p', { class: 'warn', role: 'alert', hidden: true });
  const say = (err) => { failed.textContent = err.message; failed.hidden = false; failed.scrollIntoView({ block: 'nearest' }); };
  const act = (work) => async () => { failed.hidden = true; try { const said = await work(); if (said?.motions) data = said; else data = await api('/api/move'); draw(); } catch (err) { say(err); } };
  const post = (what, more = {}) => act(() => api('/api/move/test', { method: 'POST', body: { what, ...more } }));

  // ---------- Which way ----------
  const top = part({ class: 'move-ways' }, (ways, film) => [
    el('h2', { textContent: 'How should it move?' }),
    el('div', { class: 'three' }, ways.map((w) => el('div', { class: 'card' }, [
      el('h3', { textContent: w.name }), el('p', { textContent: w.says }),
      ...(w.ready ? [] : [hint(w.why)]),
      button(w.id === 'manual' ? 'Animate my own files' : w.id === 'ai' ? 'Open the scene editor' : 'Choose a movement', () => { if (w.id === 'manual') { box.close(); own(); } else if (w.id === 'ai') { box.close(); scenes(null); } else library.node.scrollIntoView({ behavior: 'smooth' }); }, { class: film ? '' : 'primary', disabled: !w.ready && w.id === 'manual' }),
    ]))),
  ]);

  // ---------- The test ----------
  const stars = (v, about, label) => el('div', { class: 'stars', role: 'group', 'aria-label': `${label}, version ${v.letter}` }, [1, 2, 3, 4, 5].map((n) => button(n <= (v.rated[about] ?? 0) ? '\u2605' : '\u2606', post('rate', { id: v.id, about, stars: n }), { class: 'star', 'aria-label': `${n} of 5`, disabled: !v.film })));
  let chosen = null; // who stands in the scene, before somebody has pressed the button
  // What is being made now is said where the button for it was pressed: beside the scene as long as it is the first picture, and below the three films afterwards.
  const busy = (t) => el('div', { class: 'row' }, [el('p', { role: 'status', textContent: t.waits ? 'It begins as soon as what is being made now is finished.' : `${t.running?.step ?? 'Getting ready'}...` }), button('Stop', post('stop'), { class: 'quiet' })]);
  const isFirst = (t) => (t.running ? !t.running.id : t.waits && !t.approved);
  const slotsNow = (t) => Object.fromEntries(t.slots.map((x) => [x.id, chosen?.[x.id] ?? x.chosen ?? '']));
  function choosing(t, at) {
    const now = slotsNow(t);
    const slot = (x) => el('label', { class: 'field' }, [
      el('span', { textContent: x.name }),
      el('select', { disabled: !!at, onchange: (e) => { chosen = { ...now, ...chosen, [x.id]: e.target.value }; now[x.id] = e.target.value; } }, [
        el('option', { value: '', textContent: 'Nobody, leave it empty', selected: !now[x.id] }),
        ...x.choices.map((c) => el('option', { value: c.id, textContent: c.ready ? c.name : `${c.name} (needs a cut-out picture or 3D file first)`, disabled: !c.ready, selected: now[x.id] === c.id })),
      ]),
      hint(x.hint),
    ]);
    return [
      hint('Only your own files from your library. The app puts nobody else in their place. The place is an empty roadside that the app painted itself.'),
      el('div', { class: 'three' }, t.slots.map(slot)),
      button(t.start && !t.short ? 'Make a new first picture' : 'Show me the first picture', () => { const uses = { ...now, ...chosen }; chosen = null; post('prepare', { uses })(); }, { class: t.start || t.opening ? '' : 'primary big', disabled: !!at }),
    ];
  }
  // First the scene: whose files are in it, and their originals beside the first picture. Nothing is filmed before somebody has said yes to that.
  function scene(t, at) {
    return [
      el('h3', { textContent: '1. Who is in the scene' }),
      t.opening ? el('div', {}, [button(`Take the opening of "${t.opening.title}" instead`, makeShort(t), { class: 'primary big', disabled: !!at }), hint('That is the short test of your film: it begins with the opening picture that you said yes to.')]) : null,
      ...choosing(t, at),
      isFirst(t) ? busy(t) : null,
      el('h3', { textContent: '2. Your originals beside the first picture' }),
      ...(!t.start ? [hint('Here you see the first picture of the three films before anything is filmed.')] : [
        el('div', { class: `three${t.originals.length === 3 ? ' four' : ''}` }, [
          el('figure', {}, [zoomable(el('img', { src: t.start, alt: 'The first picture of all three films', class: 'move-film' })), el('figcaption', { textContent: 'The first picture. Your files are placed in it as they are, only with the light and the shadow of the place. Click it to look closer.' })]),
          ...t.originals.map((o) => el('figure', {}, [o.url ? zoomable(el('img', { src: o.url, alt: `Your original: ${o.name}`, class: 'move-film' })) : el('div', { class: 'move-film blank', textContent: 'Open your library once to see a picture of this 3D file' }), el('figcaption', { textContent: `${o.name}, your original` })])),
        ]),
        t.originals.length ? null : hint('Nobody is in the scene yet, so there is no original to compare. The three films then show only the movement.'),
        t.fresh && t.project ? hint('You can change the scene as you like and come back here with "Animate something". The app then asks for a new first picture.') : null,
        t.fresh ? null : el('p', { class: 'warn', textContent: t.project ? 'You have changed the scene since this picture was made.' : 'The scene of this picture was deleted.' }),
        el('div', { class: 'row' }, [
          t.fresh && !t.approved ? button('Yes, this picture is right', post('approve'), { class: 'primary big', disabled: !!at }) : null,
          t.approved ? badge('You said yes to this picture') : null,
          t.fresh ? null : button('Show it as it is now', post('prepare'), { class: 'primary', disabled: !!at }),
          t.project ? button('Change size, place, light and shadow', () => { box.close(); openVideo(t.project); }) : null,
        ].filter(Boolean)),
      ].filter(Boolean)),
      el('h3', { textContent: '3. The three films' }),
    ].filter(Boolean);
  }
  // The buttons for what isn't made yet. The green one is for C as long as it isn't there, because only that one can be used for the scenes. The other one makes all that
  // is left, so that nobody has to come back for each film. A file that is missing is named with its size, and pressing the button is the yes to it.
  function toMake(left) {
    const make = (list, green) => {
      const files = list.filter((v) => v.addon && !v.addon.have).map((v) => v.addon);
      const all = list.length === 3;
      const what = all ? 'all three, one after the other' : `version ${list.map((v) => v.letter).join(' and ')}`;
      return button(files.length ? `Fetch ${files.reduce((sum, f) => sum + f.megabytes, 0)} MB and make ${what}` : `Make ${what}${all ? '' : ' now'}`,
        post('start', { ...(list.length === 1 && { id: list[0].id }), ...(files.length && { bring: files.map((f) => f.id) }) }), green ? { class: 'primary big' } : {});
    };
    const c = left.filter((v) => v.id === 'c');
    const ready = left.filter((v) => !v.addon || v.addon.have);
    const lists = c.length ? [c, left] : [left, ready];
    return lists.filter((list, i) => list.length && (!i || list.length !== lists[0].length)).map((list, i) => make(list, !i));
  }

  // ---------- The short test of a film ----------
  // Whoever has said yes to the opening picture of their film sees how it moves here, before any scene of it is made: one button, one film and one question.
  let real = null; // whether the real gas can of the app is brought there, once somebody has chosen
  const withReal = (t) => real ?? (t.short?.seconds ? t.short.real : true);
  const makeShort = (t) => () => { chosen = null; post('prepare', { opening: true, real: !!t.opening.fuel && withReal(t), draw: true })(); };
  const originals = (t) => (t.short.seconds && t.originals.length ? [el('h3', { textContent: 'Your originals' }), el('div', { class: 'move-came' }, t.originals.map((o) => el('figure', {}, [
    o.url ? zoomable(el('img', { src: o.url, alt: o.by ? o.name : `Your original: ${o.name}`, class: 'move-film small' })) : el('div', { class: 'move-film small blank', textContent: 'Open your library once to see a picture of this 3D file' }),
    el('figcaption', {}, o.by ? [`${o.name}, `, ...madeBy(o.by)] : [`${o.name}, your original`]),
  ])))] : []);
  function shortTest(t, at) {
    const [d, c] = [t.drawn, t.versions.find((v) => v.id === 'c')];
    const { title, fuel, taken } = t.opening;
    const long = t.short.seconds ?? 16;
    const plays = (v) => el('video', { src: v.film, controls: true, loop: true, playsInline: true, preload: 'metadata', class: 'move-film large' });
    const seen = (v) => hint(v.problems.length ? `Noticed by the app: ${v.problems.map((p) => p.what).join(', ')}.` : 'The app has looked at every picture of it, and noticed no jump, no flash and no standstill.');
    const says = (v) => el('div', { class: 'row' }, [t.saved?.id === v.id ? badge('Your film is made like this') : button('Yes, make my film like this', post('keep', { id: v.id }), { class: `big${t.saved ? '' : ' primary'}`, disabled: !!at })]);
    const can = fuel ? el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: withReal(t), disabled: !!at, onchange: (e) => { real = e.target.checked; draw(); } }), el('span', { textContent: fuel.real ? 'With the real red gas can' : `With a real red gas can instead of your drawn "${fuel.name}". Yours stays in your library.` })]) : null;
    const make = (text) => button(text, makeShort(t), { class: 'primary big', disabled: !!at });
    const missing = c.addon && !c.addon.have ? c.addon : null;
    const better = t.short.better ? el('p', { textContent: `New in the picture itself: the tire marks in the field on the left are gone. ${t.saved ? 'Your film has this picture too.' : 'With your yes, your film gets this picture too.'}` }) : null;
    const goOn = t.saved && taken ? el('div', { class: 'row' }, [button('Go on with my film', () => { box.close(); openVideo(t.opening.id); }, { class: 'primary big' })]) : null;
    // What stands beside the film: the question first, so that nobody has to look for it, and then what they brought, to compare.
    const beside = [
      taken ? null : el('p', { class: 'warn', textContent: 'You have changed the opening since this was made.' }),
      better, ...(c.film ? [] : [says(d)]), goOn, d.older ? el('p', { textContent: TEST_BEFORE }) : null, c.film ? null : seen(d), ...originals(t),
    ].filter(Boolean);
    const again = d.film && taken && t.approved;
    return [
      el('h2', { textContent: 'The short test of your film' }),
      el('p', { textContent: `The first ${long} seconds, the way your film will play. It begins with the opening picture of "${title}" that you said yes to: you look out of your window, get out, walk over with your eyes on them, find the gas can in the grass, and pick it up.` }),
      ...(!d.film ? [] : c.film ? [
        el('div', { class: 'three' }, [d, c].map((v) => el('div', {}, [el('h3', { textContent: v.drawn ? 'Drawn by the app alone' : 'Filmed by the video AI, with your files on it' }), plays(v), says(v), seen(v)]))),
        ...beside,
      ] : [el('div', { class: 'move-beside' }, [plays(d), el('div', {}, beside)])]),
      at ? busy(t) : null,
      t.failed ? el('p', { class: 'warn', textContent: `It stopped: ${t.failed.says}` }) : null,
      ...(at ? [] : again ? [el('details', {}, [el('summary', { textContent: 'Make it again' }), can, make('Make it again')].filter(Boolean))] : [
        can, el('div', { class: 'row' }, [make(d.film ? 'Make it again' : 'Make the short test')]),
        hint('The app draws it by itself, without any video AI. That takes a few minutes on this Mac, and it costs nothing.'),
      ]),
      ...(d.film ? [] : originals(t)),
      ...(d.film && taken && !at ? [el('details', { open: !!c.film }, [
        el('summary', { textContent: 'Compare it with the video AI' }),
        el('p', { textContent: `${c.how} ${c.limits[0]}` }),
        t.why ? el('p', { class: 'warn', textContent: t.why }) : el('div', { class: 'row' }, [button(`${missing ? `Fetch ${missing.megabytes} MB and film` : 'Film'} the same seconds${c.film ? ' again' : ''}`, post('start', { id: 'c', ...(missing && { bring: [missing.id] }) }))]),
        hint(`It costs nothing, and it can take 20 to 60 minutes on this Mac.${c.scenes ? ` ${c.scenes}` : ''}`),
      ].filter(Boolean))] : []),
      t.earlier.length ? el('details', {}, [el('summary', { textContent: 'What was filmed before' }), filmsBefore(t)]) : null,
      el('details', {}, [el('summary', { textContent: 'Compare three ways of the video AI, with files that I choose myself' }), hint('The same 8 seconds, three times, beside a dirt road. The films of your short test stay.'), ...choosing(t, at)]),
    ];
  }
  const filmsBefore = (t) => el('div', { class: 'three' }, t.earlier.map((f) => el('div', {}, [el('p', { textContent: `${f.letter}. ${f.name}` }), el('video', { src: f.film, controls: true, loop: true, muted: true, playsInline: true, preload: 'metadata', class: 'move-film' })])));
  const test = part({ class: 'move-test' }, (t) => {
    if (t.short && t.opening) return shortTest(t, t.running || t.waits);
    const missing = t.versions.filter((v) => v.addon && !v.addon.have);
    const left = t.versions.filter((v) => !v.film);
    const all = [...t.versions, t.drawn]; // D is no way of the video AI, so it stands beside the three, and nothing that counts them counts it
    const at = t.running || t.waits;
    const rows = [
      ['How the movement gets to the video AI', (v) => v.how],
      ['What it means for the scenes of your film', (v) => v.scenes],
      ['Visual quality', (v) => [stars(v, 'looks', 'Visual quality'), v.film ? el('small', { textContent: v.problems.length ? `Noticed by the app: ${v.problems.map((p) => p.what).join(', ')}.` : 'The app noticed no jump, no flash and no standstill.' }) : null]],
      ['Motion accuracy', (v) => (v.drawn ? 'Drawn along the measured path, so there is nothing to measure.' : !v.film ? 'Measured after it is made' : v.motion?.score === null || !v.motion ? 'Could not be measured. The place in this film does not hold together enough to follow the camera.' : [el('strong', { textContent: share(v.motion.score) }), el('small', { textContent: v.motion.late === null ? 'The turns come at quite other moments.' : Math.abs(v.motion.late) < 0.1 ? 'On time.' : `${s(Math.abs(v.motion.late))} ${v.motion.late > 0 ? 'late' : 'early'}.` })])],
      ['Your impression of the movement', (v) => stars(v, 'moves', 'The movement')],
      ['Character consistency', (v) => [stars(v, 'same', 'Character consistency'), el('small', { textContent: 'Is everything of yours at the end still the same as in the beginning? This needs your eyes. After your stars you see what the app measured.' }), ...(v.laid || v.drawn ? [el('small', { textContent: v.drawn ? 'In this film they are your files themselves. No AI has touched them.' : 'In this film they are your files themselves, laid over it. The video AI has never seen them.' })] : []), ...(v.alike ?? []).map((x) => el('small', { textContent: x.text }))]],
      ['Time on this Mac', (v) => (v.measured ? upper(long(v.measured.seconds)) : 'Not measured yet')],
      ['Memory of this Mac at most', (v) => (v.measured?.memory ? `${size(v.measured.memory)}${v.measured.swap > 2 ** 30 ? `, and ${size(v.measured.swap)} moved to the disk` : ''}` : v.drawn ? 'No AI model is loaded for it.' : v.measured ? 'Could not be read' : 'Not measured yet')],
      ['Additional cost', () => '$0'],
      ['Size of the picture', (v) => (v.size ? `${v.size.width} x ${v.size.height}${v.size.fps ? `, with ${v.size.fps} pictures a second` : ''}` : v.drawn ? 'As large as your finished film' : 'The largest that this Mac can film')],
      ['Technical limits', (v) => el('ul', {}, v.limits.map((textContent) => el('li', { textContent })))],
    ];
    const controls = t.versions[0].motion?.parts ?? [['turn', 'Head turns left and right'], ['nod', 'Looking down and up'], ['walk', 'The way of the steps'], ['time', 'When it happens'], ['body', 'Legs and hands']].map(([id, name]) => ({ id, name }));
    const told = (v, id) => (v.drawn ? (id === 'body' ? 'Worked out by the app' : 'Drawn exactly like it') : v.id === 'a' || (v.id === 'b' && id === 'body') ? 'Only suggested by words' : 'Shown to the video AI');
    const result = (v, id) => { if (!v.film || v.drawn) return null; const p = v.motion?.parts?.find((x) => x.id === id); return id === 'body' ? 'Look yourself: nothing here can measure it.' : p?.share === null || p?.share === undefined ? 'Could not be measured' : `${followed(p.share)} (${share(p.share)})`; };
    return [
      el('h2', { textContent: 'The same 8 seconds, three times' }),
      el('p', { textContent: 'You have just got out of your car beside a dirt road, in a red sunset. You look at the stranded vehicle, walk a few steps through the grass, see your own shoes and hands, look up to the right and find the gas can. The driver never moves. All three films show the same seconds and begin with the same picture, and the video AI gets the same words for the movement. What is different is how the movement of your reference video reaches it, and that in C it never sees your own files: they are laid over its film exactly as they are. D stands beside them, so that you can compare: the same seconds drawn by the app alone, without any video AI.' }),
      ...scene(t, at),
      el('div', { class: 'three four apart' }, all.map((v) => el('div', {}, [
        el('h3', { textContent: `${v.letter}. ${v.name}` }),
        v.film ? el('video', { src: v.film, controls: true, loop: true, muted: true, playsInline: true, preload: 'metadata', class: 'move-film' }) : el('div', { class: 'move-film blank', textContent: 'Not made yet' }),
        v.film ? el('div', { class: 'row' }, [button(t.saved?.id === v.id ? 'This way is saved' : 'Save this way for the movement', post('keep', { id: v.id }), { disabled: t.saved?.id === v.id }), button(v.drawn ? 'Draw it again' : 'Film it again', post('start', { id: v.id }), { class: 'quiet', disabled: !!at || !t.approved })]) : null,
        ...(v.drawn && !v.film && !at && t.approved && !t.why ? [el('div', { class: 'row' }, [button('Draw it now', post('start', { id: v.id }), left.length ? {} : { class: 'primary' })]), hint('It costs nothing, and takes a few minutes at most.')] : []),
      ].filter(Boolean)))),
      all.some((v) => v.film) ? button('Play all from the beginning', () => { for (const v of test.node.querySelectorAll('video')) { v.currentTime = 0; v.play().catch(() => {}); } }) : null,
      at && !isFirst(t) ? busy(t) : null,
      t.failed ? el('p', { class: 'warn', textContent: `It stopped: ${t.failed.says}` }) : null,
      t.why ? el('p', { class: 'warn', textContent: t.why }) : null,
      !at && left.length && !t.approved ? hint('They can be made as soon as you have said yes to the first picture.') : null,
      !at && left.length && !t.why && t.approved ? el('div', {}, [
        el('div', { class: 'row' }, toMake(left)),
        hint(`It costs nothing, and every film can take 10 to 40 minutes on this Mac. Nobody knows it exactly before the first one.${left.some((v) => v.id === 'c') ? ' Of these three only C can be used for the scenes of your film, so it comes first. A and B are there to compare it with.' : ''}${missing.length ? ' The free files are only fetched when you press a button that names their size.' : ''}`),
      ]) : null,
      el('div', { class: 'wide' }, [el('table', {}, [
        el('thead', {}, [el('tr', {}, [el('th', {}), ...all.map((v) => el('th', { scope: 'col', textContent: `${v.letter}. ${v.name}` }))])]),
        el('tbody', {}, rows.map(([name, cell]) => el('tr', {}, [el('th', { scope: 'row', textContent: name }), ...all.map((v) => el('td', {}, [].concat(cell(v)).filter(Boolean)))]))),
      ])]),
      el('h3', { textContent: 'What was followed, and what was only suggested' }),
      el('div', { class: 'wide' }, [el('table', {}, [
        el('thead', {}, [el('tr', {}, [el('th', {}), ...all.map((v) => el('th', { scope: 'col', textContent: v.letter }))])]),
        el('tbody', {}, controls.map(({ id, name }) => el('tr', {}, [el('th', { scope: 'row', textContent: name }), ...all.map((v) => el('td', {}, [told(v, id), result(v, id) ? el('small', { textContent: result(v, id) }) : null].filter(Boolean)))]))),
      ])]),
      t.guides.rough ? el('details', {}, [el('summary', { textContent: 'See the two films that B and C are shown' }), el('div', { class: 'three' }, [['depth', 'B: how far away everything is'], ['rough', 'C: the place, and your own hands and legs, as the app draws them']].map(([k, name]) => el('div', {}, [el('p', { textContent: name }), el('video', { src: t.guides[k], controls: true, loop: true, muted: true, playsInline: true, preload: 'metadata', class: 'move-film' })])))]) : null,
      t.earlier.length ? el('details', {}, [el('summary', { textContent: 'Films of an earlier scene' }), filmsBefore(t)]) : null,
    ];
  });

  // ---------- The movements ----------
  const file = el('input', { type: 'file', accept: 'video/*,.mov,.mp4,.m4v', hidden: true });
  file.addEventListener('change', () => {
    const [video] = file.files;
    file.value = '';
    if (!video) return;
    data.reading = { step: 'Reading the video' };
    draw();
    act(async () => { const m = await api(`/api/move/motions?name=${encodeURIComponent(video.name.replace(/\.\w+$/, ''))}`, { method: 'POST', raw: video, type: video.type || 'video/mp4' }); open = m.id; })();
  });
  const worked = (m) => Object.entries(m.worked).map(([way, w]) => `${{ depth: 'By distance', real: 'By a rough 3D film', words: 'Only said' }[way]}: ${share(w.score)}${w.times > 1 ? ` on average of ${w.times} clips` : ''}${w.liked ? ', saved by you' : ''}.`);
  const library = part({ class: 'move-library' }, (motions, now, unfolded, film) => [
    el('h2', { textContent: 'Movements' }),
    el('p', { textContent: 'Choose one for a scene, or add a video that shows the movement you want. Only its movement is read. Who and what is in it is never given to a model.' }),
    el('div', { class: 'row' }, [button('Add a reference video', () => file.click(), { class: film ? '' : 'primary', disabled: !!now?.step }), now?.step ? el('span', { role: 'status', textContent: `${now.step}...` }) : null, now?.failed ? el('span', { class: 'warn', textContent: now.failed }) : null].filter(Boolean)),
    el('ul', { class: 'bare motions' }, motions.map((m) => el('li', { class: 'card' }, [
      el('div', { class: 'row' }, [el('strong', { textContent: m.name }), badge(m.from === 'video' || m.measured ? 'From your video' : 'Comes with the app', 'open'), el('span', { class: 'gap' }),
        button('Use it in a new scene', () => { box.close(); scenes({ id: m.id, way: data.addons.find((a) => a.id === 'real').have ? 'real' : data.addons.find((a) => a.id === 'depth').have ? 'depth' : 'words', much: 1 }); }),
        button(unfolded === m.id ? 'Close' : 'More', () => { open = open === m.id ? null : m.id; draw(); }, { class: 'quiet', 'aria-expanded': unfolded === m.id })]),
      ...(unfolded !== m.id ? [] : [
        el('p', { textContent: m.says }),
        el('p', { class: 'hint', textContent: worked(m).length ? `On this Mac so far. ${worked(m).join(' ')}` : 'Not filmed on this Mac yet, so nobody knows how well the video AI follows it.' }),
        ...(m.video ? [el('div', { class: 'move-read' }, [
          el('video', { src: m.video, controls: true, playsInline: true, preload: 'metadata', class: 'move-film' }),
          el('div', {}, [
            hint(`${m.found?.head ? 'The camera was followed through the place in 3D' : 'Only the movement of the picture could be read, not the place in 3D'}. How sure: ${share(m.sure)}. Hands, bodies and expressions can't be read out of a video with what is on this Mac.`),
            el('ul', {}, readAs(m).map((textContent) => el('li', { textContent }))),
            el('div', { class: 'row' }, [
              ...['from', 'to'].map((k) => el('label', { class: 'inline' }, [k === 'from' ? 'From second' : 'to', el('input', { type: 'number', min: 0, max: m.whole, step: 0.1, value: m.part[k], onchange: (e) => act(() => api(`/api/move/motions/${m.id}`, { method: 'PUT', body: { part: { ...m.part, [k]: Number(e.target.value) } } }))() })])),
              el('label', { class: 'inline' }, ['Your hand', el('select', { onchange: (e) => act(() => api(`/api/move/motions/${m.id}`, { method: 'PUT', body: { hand: e.target.value } }))() }, [['', 'No hand'], ...motions.filter((x) => x.hand && x.from === 'library').map((x) => [x.id, x.name])].map(([value, textContent]) => el('option', { value, textContent, selected: value ? motions.find((x) => x.id === value).hand.sheet === m.hand?.sheet : !m.hand })))]),
            ]),
            el('div', { class: 'row' }, [button('Rename', () => { const name = prompt('Name of this movement', m.name); if (name) act(() => api(`/api/move/motions/${m.id}`, { method: 'PUT', body: { name } }))(); }, { class: 'quiet' }), button('Delete', () => { if (confirm(`Delete "${m.name}"? Clips that were made with it stay.`)) act(() => api(`/api/move/motions/${m.id}`, { method: 'DELETE', body: {} }))(); }, { class: 'danger' })]),
          ]),
        ])] : []),
      ]),
    ]))),
  ]);

  // ---------- What the models can do ----------
  const list = part({ class: 'move-can' }, ({ asked, models, tested }, addons) => [
    el('h2', { textContent: 'What each model on this Mac can really do' }),
    hint(`"Partly" means that it works sometimes, or only for a part. ${tested}`),
    el('div', { class: 'wide' }, [el('table', {}, [
      el('thead', {}, [el('tr', {}, [el('th', {}), ...models.map((m) => el('th', { scope: 'col' }, [m.name, el('small', { textContent: m.role }), m.installed ? badge('On this Mac') : badge('Not on this Mac', 'open')]))])]),
      el('tbody', {}, asked.map(({ id, name }) => el('tr', {}, [el('th', { scope: 'row', textContent: name }), ...models.map((m) => el('td', {}, [badge(...YES[m.can[id].state]), el('small', { textContent: m.can[id].says })]))]))),
    ])]),
    ...(addons.some((a) => !a.have) ? [el('h3', { textContent: 'Free files that are not on this Mac' }), el('ul', { class: 'bare' }, addons.filter((a) => !a.have).map((a) => el('li', { class: 'row' }, [el('span', { textContent: `${a.megabytes} MB: the video AI ${a.does}.` }), button(`Fetch ${a.megabytes} MB`, act(() => api('/api/move/addon', { method: 'POST', body: { id: a.id } })))])))] : []),
  ]);

  const first = hint('One moment...');
  const page = el('div', { class: 'move-page' }, [el('div', { class: 'row' }, [el('h1', { textContent: 'Animate something' }), el('span', { class: 'gap' }), button('Close', () => box.close(), { class: 'quiet' })]), failed, first, top.node, library.node, test.node, list.node, file]);
  function draw() {
    if (!data) return;
    first.remove();
    // Whoever has said yes to an opening picture has a film, and looks for its short test here. So that comes first, with the only bright button.
    const film = !!data.test.opening;
    if (film && top.node.previousSibling !== test.node) top.node.before(test.node);
    top.show(data.ways, film);
    library.show(data.motions, data.reading, open, film);
    test.show(data.test);
    list.show(data.abilities, data.addons);
  }
  async function look() {
    clearTimeout(timer);
    if (!box.open) return;
    try { data = await api('/api/move'); draw(); } catch (err) { say(err); }
    timer = setTimeout(look, data?.test.running || data?.test.waits || data?.reading ? 2000 : 15000);
  }
  box.replaceChildren(page);
  if (!box.open) box.showModal();
  look();
}
