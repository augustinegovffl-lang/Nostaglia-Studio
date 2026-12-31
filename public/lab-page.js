// The window of the AI Lab: the same video in two or three versions in which exactly one thing is different. Somebody watches them and chooses
// before the page says what the app thinks, and where the two do not agree is kept. When there is a film with a direction, its finished scenes come first, one
// at a time, and the version that they like best goes into the film with one press.
import { el } from './dom.js';
import { sceneChecks } from './film-part.js';
import { badge, button, copier, creditsFor, hint, many, part, newWords, STAYS_OPEN, together, track, voiceChips, voiceWords, when } from './pilot-parts.js';

const NONE = 'none';
const STATE = { making: 'Being made', asking: 'Waits for you', paused: 'Paused', failed: 'Did not work', stopped: 'Stopped' };

// api(url, { method, body }): asks the server. open(project): shows a video in the app. at: the experiment to show first. take: { base, variable },
// a finished video that is chosen already, and what is to be compared in it, or { base, scene } for a scene of the film.
export function labWindow(box, { api, open, pilot, at = null, take = null }) {
  let data = null;
  let shown = at;
  let x = null; // the experiment that is shown
  let variables = [];
  let videos = null; // finished videos that can be taken
  let busy = false;
  let more = false; // whether somebody has unfolded the other choices
  let cantOpen = false; // or what can't be compared
  const form = { with: 'idea', scene: null, mode: 'cartoon', base: '', variable: null, idea: '', many: 3, count: 1, niche: '', audience: '', feeling: '', wish: '', look: '', quality: '', cast: '', tries: 3, minutes: '', paid: false, voice: true, madeUp: false, star: '', ...(take && { with: take.scene ? 'film' : 'video', ...take }) }; // voice: the one of somebody's plan, when there is one
  const failed = el('p', { class: 'warn', role: 'alert', hidden: true });
  const say = (err) => { failed.textContent = err.message; failed.hidden = false; };
  const act = (work) => async () => { if (busy) return; busy = true; failed.hidden = true; try { await work(); draw(); } catch (err) { say(err); } finally { busy = false; } };
  const put = (id, body) => api(`/api/lab/${id}`, { method: 'PUT', body });
  const show = (id) => act(async () => { shown = id; box.scrollTop = 0; x = id ? await api(`/api/lab/${id}`) : null; if (!id) data = await api('/api/lab'); });

  const plan = () => data?.voice ?? { ready: false, names: {}, silent: [] };

  // The film with a direction, and which of its scenes can be compared: the one that is chosen, or else the one to begin with.
  const film = () => data?.film ?? null;
  const hasFilm = () => !!film() || data?.only === 'film' || form.with === 'film';
  const pickScene = () => { form.scene = film()?.scenes.find((s) => s.scene === form.scene && !s.why)?.scene ?? film()?.at ?? null; return form.scene; };

  // ---------- A new experiment ----------
  async function vary() {
    if (form.with === 'film') {
      variables = pickScene() ? (await api(`/api/lab/variables?base=${film().id}&scene=${form.scene}&many=${form.many}`)).variables : [];
      return sortOut();
    }
    const query = form.with === 'video' ? `base=${form.base}` : `mode=${form.mode}${form.look ? `&look=${form.look}` : ''}${form.star ? `&star=${form.star}` : ''}`;
    idea.placeholder = data?.kinds.find((k) => k.id === form.mode)?.own ? 'What happens? For example "walks up to me". Or leave it empty' : 'Your idea, or leave it empty and the app thinks one up';
    if (form.with === 'video' && !form.base) { variables = []; return undefined; }
    ({ variables } = await api(`/api/lab/variables?${query}&many=${form.many}${plan().ready && form.voice ? '&voice=1' : ''}`));
    return sortOut();
  }
  function sortOut() {
    variables.sort((a, b) => !!a.not - !!b.not); // first what can be compared, then what can't, with the reason
    if (!variables.some((v) => v.id === form.variable && !v.not)) form.variable = variables.find((v) => !v.not)?.id ?? null;
  }
  // Whoever is in another video may be somebody real again.
  const change = (values) => act(async () => { Object.assign(form, 'base' in values && values.base !== form.base ? { madeUp: false } : {}, values); await vary(); });
  const begin = (body) => act(async () => { x = await api('/api/lab', { method: 'POST', body }); shown = x.id; form.idea = ''; idea.value = ''; });
  const idea = el('textarea', { rows: 2, maxLength: 600, placeholder: 'Your idea, or leave it empty and the app thinks one up', 'aria-label': 'Your idea', oninput: () => { form.idea = idea.value; } });
  const field = (label, key, placeholder) => el('label', {}, [label, el('input', { type: 'text', maxLength: 160, value: form[key], placeholder, oninput: (e) => { form[key] = e.target.value; } })]);
  const choose = (label, key, options, about = '') => el('label', {}, [label, el('select', { onchange: (e) => { if (['look', 'many'].includes(key)) change({ [key]: e.target.value })(); else form[key] = e.target.value; } }, options.map(([value, textContent]) => el('option', { value, textContent, selected: String(form[key]) === String(value) }))), about ? el('small', { textContent: about }) : null].filter(Boolean));
  // How long the versions are, and how long this Mac works on them.
  const howLong = (n, takes, usual) => `${takes?.many ?? n} versions of ${takes?.seconds ?? usual} seconds${takes?.part ? ', because only the beginning of your video is used' : ''}.${takes?.minutes ? ` This Mac needs about ${many(takes.minutes, 'minute')} for them.` : ''}`;
  // One finished scene of the film. What it takes to choose here is one scene and one thing, and nothing else.
  const ofFilm = (state, list, now, variable) => {
    if (!now) return [hint('Here you can compare versions of a scene of your Gaming Nostalgia film. It isn\'t begun yet. Close this window and press "First-person meeting".')];
    const { id, title, scenes } = now;
    if (!scenes.some((s) => !s.why)) return [el('p', { textContent: `No scene of "${title}" is made yet. As soon as the first one is, you can compare versions of it here.` }), el('div', { class: 'row' }, [button('Open the film', () => { box.close(); open(id); }, { class: 'primary big' })])];
    const chosen = list.find((v) => v.id === state.variable);
    const [can, cant] = [list.filter((v) => !v.not), list.filter((v) => v.not)];
    return [
      el('div', { class: 'row', role: 'radiogroup', 'aria-label': 'Which scene' }, scenes.map((s) => button(`${s.n} ${s.name}`, change({ scene: s.scene }), { class: 'chip', role: 'radio', 'aria-checked': String(s.scene === state.scene), 'aria-pressed': String(s.scene === state.scene), disabled: !!s.why, title: s.why ?? '' }))),
      hint('Your film stays exactly as it is. The versions are copies, and the one that you like best can go into it afterwards.'),
      el('h4', { textContent: 'The one thing that is different' }),
      can.length ? el('div', { class: 'variables', role: 'radiogroup' }, can.map(variable)) : el('p', { class: 'warn', textContent: 'Nothing can be compared in this scene.' }),
      cant.length ? el('details', { open: cantOpen, ontoggle: (e) => { cantOpen = e.target.open; } }, [el('summary', { textContent: `${many(cant.length, 'thing')} that can't be compared in this scene, and why` }), el('div', { class: 'variables' }, cant.map(variable))]) : null,
      el('div', { class: 'row' }, [
        button('Make the versions', () => begin({ base: id, scene: state.scene, variable: state.variable, many: state.many })(), { class: 'primary big', disabled: !chosen }),
        chosen ? hint(`${chosen.takes.many} versions of about ${chosen.takes.seconds} seconds: ${chosen.takes.labels.join(' / ')}. The first one is your scene as it is now. The app draws the others, without any AI.`) : null,
      ].filter(Boolean)),
    ].filter(Boolean);
  };
  const fresh = part({ class: 'lab-new' }, (state, list, kinds, films, most, seconds, voice, claude, players, now) => {
    const chip = (text, on, press) => button(text, press, { class: 'chip', 'aria-pressed': String(on) });
    const chosen = list.find((v) => v.id === state.variable);
    const variable = (v) => el('label', { class: v.not ? 'locked' : '', title: v.not ?? '' }, [
      el('input', { type: 'radio', name: 'variable', checked: v.id === state.variable, disabled: !!v.not, onchange: change({ variable: v.id }) }), el('span', {}, [el('strong', { textContent: v.name }), el('small', { textContent: v.not ?? v.about })]),
    ]);
    const kind = kinds.find((k) => k.id === state.mode);
    const own = state.with === 'idea' && !!kind?.own; // a meeting that is put together out of somebody's library
    const [can, cant] = [list.filter((v) => !v.not), list.filter((v) => v.not)];
    const says = state.with === 'video' ? chosen?.says : null;
    const head = [
      el('h3', { textContent: 'What do you want to compare?' }),
      el('div', { class: 'row' }, [state.hasFilm ? chip('Your film', state.with === 'film', change({ with: 'film' })) : null, chip('A new idea', state.with === 'idea', change({ with: 'idea' })), chip('One of my videos', state.with === 'video', change({ with: 'video', base: films.some((v) => v.project === form.base) ? form.base : films[0]?.project || '' }))].filter(Boolean)),
    ];
    if (state.with === 'film') return [...head, ...ofFilm(state, list, now, variable)];
    return [
      ...head,
      state.with === 'idea' ? el('div', { class: 'row' }, kinds.map((k) => chip(k.name, k.id === state.mode, change({ mode: k.id, look: '', star: '' })))) : films.length ? el('label', {}, ['Which video?', el('select', { onchange: (e) => change({ base: e.target.value })() }, films.map((v) => el('option', { value: v.project, textContent: `${v.title} (${v.modeName})`, selected: v.project === state.base })))]) : hint('There is no finished video yet.'),
      own && players.length > 1 ? el('div', { class: 'row', role: 'radiogroup', 'aria-label': 'Who plays' }, [chip('Whoever fits', !state.star, change({ star: '' })), ...players.map((p) => chip(p.name, p.id === state.star, change({ star: p.id })))]) : null,
      state.with === 'idea' ? idea : hint('Your video stays exactly as it is. The versions are copies.'),
      list.length ? el('h4', { textContent: 'The one thing that is different' }) : null,
      can.length ? el('div', { class: 'variables', role: 'radiogroup' }, can.map(variable)) : list.length ? el('p', { class: 'warn', textContent: own ? list.find((v) => v.id === 'way').not : 'Nothing can be compared in it right now.' }) : null,
      cant.length ? el('details', { open: cantOpen, ontoggle: (e) => { cantOpen = e.target.open; } }, [el('summary', { textContent: `${many(cant.length, 'thing')} that can't be compared here, and why` }), el('div', { class: 'variables' }, cant.map(variable))]) : null,
      el('details', { open: more, ontoggle: (e) => { more = e.target.open; } }, [
        el('summary', { textContent: 'More choices, all optional' }),
        el('div', { class: 'fields' }, [
          choose('Versions', 'many', Array.from({ length: most - 1 }, (_, i) => [i + 2, `${i + 2} versions`])),
          ...(state.with === 'idea' && !own ? [
            choose('Experiments', 'count', [1, 2, 3, 4, 5].map((n) => [n, many(n, 'experiment')]), 'More than one only without your own idea'), field('What it is about', 'niche', 'For example: animals'), field('Who it is for', 'audience', 'For example: people born in the 80s'), field('How it should feel at the end', 'feeling', 'For example: warm'),
            choose('Style', 'look', [['', 'The usual one'], ...(kind?.looks ?? []).map((l) => [l.id, l.name])]), choose('Characters from', 'cast', [['', 'New ones'], ...films.map((v) => [v.project, v.title])], 'They keep their look'), choose('Quality', 'quality', [['', 'The usual one'], ['draft', 'Quick draft']]),
          ] : []),
          choose('Tries for one scene', 'tries', [[1, '1 try'], [2, '2 tries'], [3, '3 tries']]), choose('Longest time', 'minutes', [['', 'As in the Autopilot'], [30, '30 minutes'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours']]),
          claude ? choose('Who writes', 'paid', [[false, 'The free writer of this Mac'], [true, 'Claude, inside of the limit I set in the Autopilot']]) : null,
        ].filter(Boolean)),
        state.with === 'idea' && !own ? field('Anything else', 'wish', 'What the story should have in it') : null,
      ].filter(Boolean)),
      state.with === 'idea' ? voiceChips(voice, state.mode, state.voice, (on) => change({ voice: on })()) : null,
      says ? voiceChips({ ready: true, names: { now: says.name ?? 'the ones of my plan' } }, 'now', state.voice, (on) => change({ voice: on })()) : null,
      // Only somebody can know this, so the app never assumes it.
      chosen?.id === 'way' ? el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: state.madeUp, onchange: (e) => change({ madeUp: e.target.checked })() }), 'Nobody in this scene is a real person. The video AI never animates a real person.']) : null,
      el('div', { class: 'row' }, [
        button('Start the experiment', () => begin({ ...form, base: form.with === 'video' ? form.base : null, idea: form.with === 'idea' ? form.idea : '', paid: String(form.paid) === 'true', voice: voice.ready && form.voice })(), { class: state.ready ? 'big' : 'primary big', disabled: !chosen || !!chosen.not || (chosen.id === 'way' && !state.madeUp) }),
        hint(`${howLong(state.many, chosen?.takes, seconds)} What is the same in all of them is made only once.${state.with === 'idea' ? ` ${voiceWords(voice, state.mode, state.voice, creditsFor(seconds, state.many))}${kind?.page && !state.look ? ` ${STAYS_OPEN}` : ''}` : says ? ` ${newWords(voice, chosen.id, state.voice, says)}` : ''}`),
      ]),
    ].filter(Boolean);
  });

  const lines = (title, all) => (all.length ? [el('h3', { textContent: title }), el('ul', {}, all.map((e) => el('li', {}, [
    el('div', {}, [el('strong', { textContent: e.title }), hint([when(e.at), e.state === 'done' ? (e.mine === null ? 'Ready. Which one is best?' : e.mine === NONE ? 'You saw no difference' : `You chose ${e.minesLetter}${e.picked ? (e.pickedLetter === e.minesLetter ? ', and so did the app' : `, the app chose ${e.pickedLetter}`) : ''}`) : e.job?.error ?? STATE[e.state] ?? e.state].filter(Boolean).join(' \u00b7 '))]),
    button(e.state === 'done' && e.mine === null ? 'Watch and choose' : 'Open', show(e.id), { class: e === all.find((x) => x.state === 'done' && x.mine === null) ? 'primary' : '' }), // one after the other
  ])))] : []);
  // Whatever is not over yet stands above everything else: what waits for a choice, and what is being made.
  const isOpen = (e) => (e.state === 'done' ? e.mine === null : e.state !== 'stopped');
  const waiting = part({ class: 'lab-list' }, (all) => lines(all.some((e) => e.state === 'done') ? 'Your choice is wanted' : 'Not finished yet', all));
  const list = part({ class: 'lab-list' }, (all, agreement, trust) => [
    ...lines('Experiments', all),
    agreement.of ? hint(`You and the app chose the same version in ${agreement.same} of ${many(agreement.of, 'experiment')}.${trust.length ? ` Its reasons count as much as they were right: ${trust.slice(0, 4).map((t) => `${t.aspect.toLowerCase()} ${t.same ?? ''}${t.same !== undefined ? ` of ${t.of}` : ''}`.trim()).join(', ')}.` : ''}`) : null,
  ]);
  // One press is enough for the first one: its story and its three first lines came with the app, see src/lab/first.js.
  const start = part({ class: 'lab-first' }, (first, voice) => {
    if (!first) return null;
    const { title, about, minutes, letters, ...wants } = first;
    return [
      el('div', {}, [
        el('h3', { textContent: title }), hint(about),
        hint(`${voiceWords(voice, wants.mode, voice.ready, Math.ceil(letters / 50) * 50)}${minutes ? ` This Mac needs about ${many(minutes, 'minute')} for it.` : ''}`),
      ]),
      el('div', { class: 'stack' }, voice.names[wants.mode] ? [button(`Make it with ${voice.names[wants.mode]}`, begin({ ...wants, voice: true }), { class: 'primary big' }), button('With the free voice', begin(wants), { class: 'quiet' })] : [button('Make it', begin(wants), { class: 'primary big' })]),
    ];
  });

  // ---------- One experiment ----------
  const one = part({ class: 'lab-one' }, (now) => {
    if (!now) return null;
    const { job, versions, told } = now;
    const running = job && ['working', 'waiting'].includes(job.state) && now.state !== 'done';
    const head = [
      el('div', { class: 'row' }, [button('Back', show(null)), el('h3', { textContent: now.title }), now.state !== 'done' ? badge(STATE[now.state] ?? now.state, ['failed', 'stopped'].includes(now.state) ? 'wrong' : 'open') : null].filter(Boolean)),
      hint(now.variable.about),
    ];
    if (now.state !== 'done') {
      return [...head, track(now.steps, null), el('p', { role: 'status', class: job?.error ? 'warn' : '', textContent: job?.error ?? job?.note ?? '' }),
        el('div', { class: 'row' }, [
          now.state === 'asking' ? button('Answer it in the Autopilot', () => { box.close(); pilot(); }, { class: 'primary' }) : null,
          running ? button('Pause', act(async () => { await api(`/api/autopilot/jobs/${job.id}`, { method: 'PUT', body: { what: 'pause' } }); })) : null,
          ['paused', 'failed'].includes(now.state) ? button('Go on', act(async () => { await api(`/api/autopilot/jobs/${job.id}`, { method: 'PUT', body: { what: 'go-on' } }); }), { class: 'primary' }) : null,
          now.state !== 'stopped' ? button('Stop it', act(async () => { await api(`/api/autopilot/jobs/${job.id}`, { method: 'PUT', body: { what: 'stop' } }); }), { class: 'quiet' }) : null,
        ].filter(Boolean)),
        versions.length ? el('ul', { class: 'plain-list' }, versions.map((v) => el('li', { textContent: `${v.letter}: ${v.label}${v.error ? `. Did not work: ${v.error}` : v.url ? '. Finished' : ''}` }))) : null];
    }
    const words = el('input', { type: 'text', maxLength: 500, placeholder: 'Why? One word is enough', 'aria-label': 'Why', value: now.note ?? '' });
    const pick = (id) => act(async () => { x = await put(now.id, { choose: id, words: words.value }); data = await api('/api/lab'); box.scrollTop = 0; });
    const weak = (v) => (v.weak?.length ? el('ul', { class: 'plain-list' }, v.weak.slice(0, 4).map((w) => el('li', { class: 'wrong', textContent: `${w.name}${w.at?.length ? `, scene ${[...new Set(w.at)].join(', ')}` : ''}: ${w.text}` }))) : hint('Nothing wrong was found.'));
    // A scene of their film has no points. Below it stands how long it is, what the app can tell about it, and once they have chosen, a press puts it into the
    // film. For the one that they chose that button stands above all of them, and it is the only bright one.
    const tenths = (n) => Math.round(n * 10) / 10;
    const lasts = (v) => { const [is, by] = [tenths(v.seconds), tenths(tenths(v.seconds) - tenths(versions[0].seconds))]; return hint(`${is} seconds${by ? `, ${Math.abs(by)} ${by > 0 ? 'longer' : 'shorter'} than A` : ''}`); };
    const checked = (v) => (v.checks.length ? el('ul', { class: 'bare checked' }, sceneChecks(v.checks).map(({ level, text }) => el('li', { class: level === 'warn' ? 'warn' : '', textContent: text }))) : hint('The app could not check it.'));
    const best = versions.find((v) => v.id === (now.mine && now.mine !== NONE ? now.mine : now.picked));
    const take = (v, text, look) => button(text, act(async () => { x = await put(now.id, { film: v.id }); box.scrollTop = 0; }), look);
    const intoFilm = (v) => (now.film.has === v.id ? [hint('Your film has this one')] : now.film.why ? [] : [take(v, 'Take it into my film', { class: 'text' })]);
    const films = el('div', { class: `lab-versions v${versions.length}` }, versions.map((v) => el('article', { class: now.mine === v.id ? 'mine' : '' }, [
      el('div', { class: 'between' }, [el('h4', { textContent: `Version ${v.letter}` }), el('span', {}, [now.mine === v.id ? badge('Your choice') : null, told && now.picked === v.id ? badge('The app\'s choice', 'open') : null].filter(Boolean))]),
      v.url ? el('video', { src: v.url, controls: true, playsInline: true, preload: 'auto' }) : el('div', { class: 'blank', textContent: v.error ?? 'Not there any more' }),
      el('p', { textContent: v.label }), now.film ? lasts(v) : null,
      ...(told ? now.film ? [checked(v)] : [hint(v.percent !== null ? `${Math.round(v.percent)} of 100 points for what could be checked` : `${v.points} of the ${v.of} points that could be checked`), weak(v)] : v.url ? [button('This one is best', pick(v.id), { class: 'primary' })] : []),
      ...(told && v.project && now.film ? intoFilm(v) : told && v.project ? [el('div', { class: 'row tight' }, [
        button('Open it', () => { box.close(); open(v.project); }, { class: 'text' }),
        v.taken ? hint('It is one of your videos') : button('Put it into my videos', act(async () => { x = await put(now.id, { keep: v.id }); }), { class: 'text' }),
      ])] : []),
    ].filter(Boolean))));
    // What comes next for their film: the one that they chose can go into it, or it is there already and waits for their yes.
    const { n, has, kept, why } = now.film ?? {};
    const inFilm = !told || !now.film ? null : why ? hint(why) : best?.project && has !== best.id ? el('div', { class: 'row' }, [
      take(best, `Take version ${best.letter} into my film`, { class: 'primary big' }), hint(`Scene ${n} is version ${versions.find((v) => v.id === has).letter} now. It is kept, so you can go back to it.`),
    ]) : has === versions[0].id ? hint(best ? 'Your film has this one already, so nothing has to be changed.' : 'Your film stays as it is.') : el('div', { class: 'row' }, [
      el('strong', { role: 'status', textContent: `Scene ${n} of your film is version ${versions.find((v) => v.id === has).letter} now.${kept ? ' It has your yes.' : ''}` }),
      kept ? null : button('Say whether it is right', () => { box.close(); pilot(); }, { class: 'primary big' }),
    ].filter(Boolean));
    // Before the choice only the films, afterwards first of all what came out of it.
    const answer = !told ? [] : [
      el('p', { class: 'lead', role: 'status', textContent: !now.picked ? `${now.mine && now.mine !== NONE ? `You chose ${now.minesLetter}. ` : ''}${now.film ? 'Nothing that the app can measure sets them apart, so only you can tell.' : 'The app sees no clear winner.'}` : now.mine === null ? `The app would take ${now.pickedLetter}.` : now.mine === NONE ? `You saw no difference. The app would take ${now.pickedLetter}.` : now.mine === now.picked ? `You and the app chose the same one: ${now.pickedLetter}.` : `You chose ${now.minesLetter}, the app would take ${now.pickedLetter}. Yours counts, and its reasons count a little less from now on.` }),
      inFilm,
      now.reasons?.length && !(now.film && !now.picked) ? el('ul', { class: 'plain-list' }, now.reasons.map((r) => el('li', { textContent: now.picked ? `${r.for ? 'For it' : 'Against it'}: ${r.text}` : r.text }))) : null,
      now.note ? el('p', { class: 'said', textContent: `You wrote: \u201c${now.note}\u201d` }) : null,
      now.mine === null ? el('div', { class: 'row' }, versions.filter((v) => v.url).map((v) => button(`${v.letter} is best`, pick(v.id)))) : null,
    ];
    const below = !told ? [
      el('div', { class: 'row' }, [button('Play all together', () => together(films)), button('I see no difference', pick(NONE)), words]),
      hint(now.film ? 'The app has checked all of them. You see what it found after your choice, so that it doesn\'t influence you.' : 'The app has chosen too. You see its choice after yours, so that it doesn\'t influence you.'), button('Show it without choosing', act(async () => { x = await put(now.id, { show: true }); }), { class: 'text' }),
    ] : [
      el('div', { class: 'row' }, [button('Play all together', () => together(films)), now.mine === null ? null : button('Choose again', act(async () => { x = await put(now.id, { choose: null }); }), { class: 'quiet' })].filter(Boolean)),
      now.votes?.length ? el('details', {}, [el('summary', { textContent: 'Every comparison' }), el('table', {}, [
        el('thead', {}, [el('tr', {}, ['What', 'Compared', 'Better', 'Why'].map((textContent) => el('th', { textContent })))]),
        el('tbody', {}, now.votes.map((v) => el('tr', {}, [v.aspect, `${v.first} and ${v.second}`, v.chose ?? 'a draw', v.why ?? ''].map((textContent) => el('td', { textContent }))))),
      ])]) : null,
      hint(now.film ? 'One scene gets no points. The app only checks what was decided about your film, whether everything looks like your own pictures, and whether it goes over into the scenes around it.' : 'Points and reasons are the opinion of the app. They say nothing about how many people would watch it.'),
      copier(async () => (await api(`/api/autopilot/letter?experiment=${now.id}`)).text),
    ];
    return [...head, ...answer, films, ...below].filter(Boolean);
  });

  // ---------- All of it ----------
  const unfold = el('summary', { textContent: 'Or compare something else' });
  const other = el('details', { class: 'lab-other', open: true }, [unfold, fresh.node]);
  // Until the first answer is there. While this Mac draws something that can take a few seconds, and nobody should look at empty frames then.
  const moment = hint('One moment\u2026');
  for (const node of [start.node, waiting.node, one.node, other, list.node]) node.hidden = true;
  let folded = null;
  function draw() {
    if (!data) return;
    [moment.hidden, one.node.hidden] = [true, !shown];
    one.show(shown ? x : null);
    // A part with nothing in it stays away, or there would be an empty frame.
    for (const p of [start, waiting, fresh, list]) p.node.hidden = !!shown || !p.node.hasChildNodes();
    other.hidden = !!shown;
    if (shown) return;
    // The one that comes with the app is a new idea, so whoever has a film sees it only when they look for one.
    const first = data.experiments.length || take || (hasFilm() && form.with !== 'idea') ? null : data.first;
    // When there is one thing to do here, everything else is folded away. That is decided once, or it would close under somebody who is writing.
    if (folded === null) {
      folded = !take && (!!first || data.experiments.some((e) => e.state === 'done' && e.mine === null));
      [other.open, unfold.hidden] = [!folded, !folded];
      if (hasFilm()) other.after(start.node); // so that nothing moves away under the pointer when it appears
    }
    start.show(first, plan());
    fresh.show({ with: form.with, ready: !!first, hasFilm: hasFilm(), scene: form.scene, mode: form.mode, base: form.base, variable: form.variable, many: form.many, voice: form.voice, look: form.look, madeUp: form.madeUp || (form.with === 'idea' && data.own.madeUp), star: form.star }, variables, data.kinds, videos ?? [], data.most, data.seconds, plan(), data.claude, data.own.players, data.film);
    const all = data.experiments.map(({ id, title, at: made, state, mine, minesLetter, picked, pickedLetter, job }) => ({ id, title, at: made, state, mine, minesLetter, picked, pickedLetter, job: job && { error: job.error } }));
    waiting.show(all.filter(isOpen));
    list.show(all.filter((e) => !isOpen(e)), data.agreement, data.trust);
  }
  async function look() {
    if (busy) return;
    if (shown) { const now = await api(`/api/lab/${shown}`); if (shown === now.id) x = now; } else {
      data = await api('/api/lab');
      // A scene was finished or changed meanwhile, so another one is the one to begin with.
      if (form.with === 'film' && form.scene !== pickScene()) await vary();
    }
    draw();
  }
  box.replaceChildren(el('div', { class: 'between' }, [el('h2', { textContent: 'AI Lab' }), button('Close', () => box.close(), { class: 'quiet' })]), hint('The same video, with exactly one thing different. Nothing is posted anywhere.'), failed, moment, start.node, waiting.node, one.node, other, list.node);
  if (!box.open) box.showModal();
  (async () => {
    data = await api('/api/lab');
    if (shown) x = await api(`/api/lab/${shown}`);
    videos = (await api('/api/autopilot/videos')).videos.filter((v) => v.vary);
    if (!take && hasFilm()) form.with = 'film';
    await vary();
    draw();
  })().catch((err) => { moment.hidden = true; say(err); });
  const timer = setInterval(() => look().catch(say), 2500);
  box.addEventListener('close', () => clearInterval(timer), { once: true });
}
