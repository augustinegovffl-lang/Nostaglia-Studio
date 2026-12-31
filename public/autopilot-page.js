// The window of the Autopilot: what waits for you, what is being made, every finished video with its points, what the app learned from them,
// and how much it may do. What it shows comes from src/autopilot/index.js, and every press is one question to the server.
import { el } from './dom.js';
import { askAboutLines, askAboutScene, askWhichOne, filmCard } from './film-part.js';
import { askForLines } from './lines-first.js';
import { otherwise } from './otherwise.js';
import { badge, button, copier, creditsFor, gb, hint, inSentences, long, many, meters, otherStories, part, saysEarlier, size, STAYS_OPEN, together, track, upper, voiceChips, voiceWords, when } from './pilot-parts.js';
import { pointsPart } from './points-part.js';
import { macTest, testCard } from './mac-test-page.js';
import { OWN_IDEA, ownChoice, ownSettings, ownWhy, ownWords } from './own-part.js';
import { scoreHistory } from './score-chart.js';
import { askFirst, reportView } from './report-page.js';
import { askScenes } from './scenes-part.js';
import { sightPart } from './sight-part.js';
import { tastePart } from './taste-part.js';

const TABS = { now: 'Now', videos: 'Videos', learned: 'What it learned', taste: 'Your taste', sight: 'What it can check', test: 'Test this Mac', settings: 'Settings' };
const WHO = { person: 'You asked for it', pilot: 'Its own idea' };
const STATE = { waiting: 'Waits for its turn', paused: 'Paused', failed: 'Did not work', asking: 'Waits for you' };
const BAND = { top: '', made: '', small: '', scenes: 'open', weak: 'wrong', stops: 'wrong', open: 'open' };
const dollars = (n) => `$${n.toFixed(2).replace('.00', '')}`;

// api(url, body, method): asks the server. open(project, scene, { watch }): shows a video in the app, at a certain scene, or the finished film, which plays. lab(experiment, take): opens the AI Lab, see
// labWindow() for what take can be. voices(what): opens the window with all voices, see film-part.js. line: the scene whose line somebody came for, because it should sound different.
export function autopilotWindow(box, { api, open, lab, voices, tab = 'now', line = null }) {
  let data = null;
  let videos = null;
  let learned = null;
  let room = null; // how much room the videos take
  let day = null; // the report that is shown, or null for today
  let shown = null; // the report of one video
  let doneBefore = '';
  let problems = false;
  let allEvents = false;
  let most = 12;
  let saidAgain = null; // { scene, url }: the line that is being said once more, and what it was until then
  const failed = el('p', { class: 'warn', role: 'alert', hidden: true });
  const say = (err) => { failed.textContent = err.message; failed.hidden = false; };
  // Every press gives the new state of everything, so the page never has to guess.
  // The answer to a question about a scene. It is a long one, and what comes next stands at the top.
  // A second press while the first is still on its way does nothing.
  // makes: whether the next scene is made after a yes. Before that they are asked once what they say in their film.
  const answered = (job, makes = false) => {
    let sent = false;
    return async (told) => {
      if (sent) return;
      sent = true;
      const tell = async () => { await act(`/jobs/${job.id}`, { what: 'answer', ...told })(); body.scrollTop = 0; };
      await (makes && told.pick === 'next' ? wordsFirst(tell) : tell());
      sent = false;
    };
  };
  // work: what they have pressed. It is only done when they have answered.
  const wordsFirst = async (work) => { if (await askForLines(data?.film, api)) await work(); };
  const act = (url, body, method = 'PUT') => async () => { failed.hidden = true; try { take(await api(`/api/autopilot${url}`, { method, body: typeof body === 'function' ? body() : body ?? {} })); } catch (err) { say(err); } };
  // Every press on a film says which one it is about: the one that this window shows, or of, the one that a question is about. Another one can have been changed since.
  const onFilm = (what, of = null) => act('/film', () => ({ ...what, of: of ?? data.film?.project }), 'POST');
  const go = (project, scene, how) => { box.close(); open(project, scene, how); };
  // The next scene of a film is put together the same way as on its page, and then that page is open at it, so that somebody can play it and change it.
  const putNext = async (project) => { failed.hidden = true; try { const { added } = await api(`/api/projects/${project}/composite/scene`, { method: 'POST', body: { story: true } }); go(project, added); } catch (err) { say(err); } };

  // ---------- The top: what it does right now, and the two switches ----------
  const top = part({ class: 'pilot-top' }, ({ on, emergency, working, waiting, mode, title, stopping, testing, bright }) => {
    const [text, kind] = testing ? ['This Mac is being tested', ''] : emergency ? [working ? 'Emergency stop. What was just finished is saved, and then nothing runs any more.' : 'Emergency stop. Nothing runs, and nothing starts by itself.', 'wrong'] : working ? [stopping ? 'Stops after the clip that is being made' : `At work on "${title}"`, ''] : waiting ? [`${waiting.text}${waiting.what === 'hours' && waiting.awake ? ' This Mac stays awake until then.' : ''}`, 'open'] : on && mode !== 'manual' ? ['On. It looks for the next piece.', ''] : ['Off', 'open'];
    return [
      el('h2', { textContent: 'Nostalgia Autopilot' }), el('span', { class: `badge ${kind}`, role: 'status', textContent: text }),
      el('span', { class: 'gap' }),
      on && mode !== 'manual' ? button(working ? 'Stop after this clip' : 'Stop the Autopilot', act('/on', { on: false }))
        : emergency || mode !== 'manual' ? button(emergency ? 'Start again' : 'Start the Autopilot', act('/on', { on: true }), bright ? { class: 'primary' } : {}) : null,
      button('Emergency stop', act('/emergency', {}, 'POST'), { class: 'danger', disabled: !!emergency && !testing, title: 'Ends everything of the Autopilot right now, also a clip that is half finished. What is made stays.' }),
      button('Close', () => box.close(), { class: 'quiet' }),
    ];
  });
  const modes = part({ class: 'pilot-modes', role: 'radiogroup', 'aria-label': 'How much it does alone' }, (list, mode) => list.map((m) => el('label', { class: m.locked ? 'locked' : '' }, [
    el('input', { type: 'radio', name: 'pilot-mode', checked: m.id === mode, disabled: m.locked, onchange: act('/settings', { mode: m.id }) }),
    el('span', {}, [el('strong', { textContent: `${m.name}${m.locked ? ' \u{1F512}' : ''}` }), el('small', { textContent: m.about })]),
  ])));
  const tabs = part({ class: 'pilot-tabs', role: 'tablist' }, (at, waits) => Object.entries(TABS).map(([id, name]) => button(`${name}${id === 'now' && waits ? ` (${waits})` : ''}`, () => { goTo(id); }, { role: 'tab', 'aria-selected': String(id === at), class: id === at ? 'on' : '' })));

  // ---------- Now: what waits for a person ----------
  const yes = (job, text, more = {}) => el('div', { class: 'row' }, [button(text, act(`/jobs/${job.id}`, () => ({ what: 'answer', yes: true, ...more.with?.() })), { class: 'primary big' }), ...(more.also ?? [])]);
  const no = (job, text, more = {}) => {
    const words = el('input', { type: 'text', maxLength: 500, placeholder: 'What should be different?', 'aria-label': 'What should be different?' });
    return el('div', { class: 'row no' }, [words, button(text, act(`/jobs/${job.id}`, () => ({ what: 'answer', yes: false, words: words.value, ...more.with?.() })))]);
  };
  const answers = (job, yesText, noText, more = {}) => el('div', {}, [yes(job, yesText, more), no(job, noText)]);
  const again = (of) => wordsFirst(async () => { await onFilm({ better: true }, of)(); body.scrollTop = 0; });
  const ASKS = {
    'scene-ok': (job, asks, on) => [askAboutScene(asks, { goesOn: on, answer: answered(job, !asks.then?.look), compare: () => lab(null, { base: job.project, scene: asks.scene }), again: () => again(job.project), changes: () => otherwise({ ask: () => api(`/api/autopilot/film?scene=${asks.scene}&of=${job.project}`), take: async (change) => { await onFilm({ scene: asks.scene, change }, job.project)(); body.scrollTop = 0; } }) })],
    'lines-ok': (job, asks, on) => {
      const tell = answered(job);
      // A line that was said once more may stand far below, and it is the one that they want to hear now.
      const url = (scene) => asks.lines?.find((l) => l.scene === scene)?.url;
      const fresh = saidAgain && url(saidAgain.scene) !== saidAgain.url ? saidAgain.scene : null;
      if (fresh) saidAgain = null;
      const answer = (told) => { line = null; saidAgain = told.yes === false && told.scenes.length === 1 ? { scene: told.scenes[0], url: url(told.scenes[0]) } : null; return tell(told); };
      return [asks.lines ? askAboutLines(asks, { goesOn: on, first: line, fresh, answer, open: (scene) => go(job.project, scene), take: (scene, file) => { line = null; return onFilm({ scene, take: file }, job.project)(); } }) : hint(asks.text)];
    },
    'film-ok': (job, asks) => [asks.film && asks.drawn ? askWhichOne(asks, { answer: answered(job) }) : hint(asks.text)],
    // why: what speaks for the first one. finished: those whose story is written already.
    // put: somebody's own files are put together, so nothing is written or painted.
    'idea-ok': (job, { idea, ideas, why = '', finished = [], put }) => {
      let pick = idea;
      const does = () => (put ? 'Put it together' : finished.includes(pick) ? 'Take this story' : 'Write this story');
      const box = answers(job, does(), put ? 'Find something else' : 'Think up other ones', { with: () => ({ pick }) });
      const choose = (text) => { pick = text; box.querySelector('.primary').textContent = does(); };
      return [
        el('h3', { textContent: put ? 'What shall happen?' : 'Which idea shall it make?' }),
        el('div', { class: 'pick-idea', role: 'radiogroup' }, ideas.map((text) => el('label', {}, [el('input', { type: 'radio', name: `idea-${job.id}`, checked: text === idea, onchange: () => choose(text) }), el('span', { textContent: text })]))),
        why ? hint(`The first one: ${why.replace(/^It/, 'it')}`) : null, box,
      ];
    },
    'story-ok': (job, { lines, others = [], earlier = [], script, paints, text, put }) => {
      let read = false; // whether somebody looked at the other stories before they say yes to this one
      const takes = (n) => act(`/jobs/${job.id}`, { what: 'answer', yes: false, pick: n })();
      return [
        el('h3', { textContent: `${put ? 'Shall it go like this?' : 'Is this story good?'} "${job.title}"` }),
        el('ol', { class: 'story-lines' }, lines.map((l) => el('li', { class: l.later ? 'later' : '' }, [el('p', { textContent: put ? l.shows : l.says || 'Nobody speaks' }), hint(put ? (l.says ? `You say: "${l.says}"` : 'Nobody speaks') : l.shows)]))),
        lines.some((l) => l.later) ? hint('Only the bright lines are made now. The rest stays written, for when you want the whole video.') : null,
        script?.findings?.length ? el('p', { class: 'warn', textContent: `The script check: ${script.findings.slice(0, 2).join(' ')}` }) : null,
        hint(text), yes(job, put ? (job.kind === 'experiment' ? 'Make the versions' : 'Show me the pictures') : paints ? 'Paint the pictures' : 'Show me a preview', { with: () => ({ read }), ...(put && { also: [button('Change the scenes myself', () => go(job.project))] }) }),
        others.length ? otherStories(others, takes, { onRead: () => { read = true; } }) : null,
        earlier.length ? otherStories(earlier, takes, { says: saysEarlier(earlier.length) }) : null,
        no(job, put ? 'Find something else' : 'Write it again'),
      ];
    },
    'pictures-ok': (job, { pictures = [], preview, text, put }) => {
      const title = el('h3', { textContent: `${put === 'manual' ? 'Shall it look like this?' : preview ? 'Is this a good video?' : 'Shall these pictures be filmed?'} "${job.title}"` });
      const review = button('Open the review', () => go(job.project));
      // These pictures were drawn out of somebody's own files. When one of them is wrong it is the scene that has to change.
      if (put && pictures.length) return [title, hint(text), el('div', { class: 'ask-pictures' }, pictures.map((p) => el('div', {}, [el('img', { src: p.url, alt: `Scene ${p.n}` }), el('span', { textContent: p.says })]))),
        answers(job, put === 'manual' ? 'Make the video' : 'Film it', 'Find something else', { also: put === 'manual' ? [button('Change the scenes myself', () => go(job.project))] : [] })];
      const film = preview ? el('video', { controls: true, playsInline: true, ...(pictures[0]?.url ? { src: preview, poster: pictures[0].url, preload: 'none' } : { src: `${preview}#t=0.4`, preload: 'metadata' }) }) : null;
      // In the town nothing is painted, so there it is the story that can be another one.
      if (!pictures.length) return [title, el('div', { class: film ? 'ask-film' : '' }, [film, el('div', {}, [hint(text), answers(job, film ? 'Draw it in full size' : 'Go on', 'Write it again', { also: [review] })])].filter(Boolean))];
      // Whichever pictures are wrong are chosen with a tap. When none is, it is about all of them.
      const wrong = new Set();
      const again = () => (wrong.size ? `Paint ${wrong.size === 1 ? 'this one' : `these ${wrong.size}`} again` : pictures.length === 1 ? 'Paint it again' : 'Paint all of them again');
      const sayNo = no(job, again(), { with: () => ({ scenes: [...wrong] }) });
      const choose = (p) => (e) => {
        if (e.target.checked) wrong.add(p.id); else wrong.delete(p.id);
        sayNo.querySelector('button').textContent = again();
      };
      return [title, el('div', { class: film ? 'ask-film' : '' }, [film, el('div', {}, [
        hint(text), yes(job, 'Film it'),
        hint('Is a picture wrong? Tap on it, write what should be different, and it is painted again.'),
        el('div', { class: 'ask-pictures' }, pictures.map((p) => el('label', {}, [
          el('input', { type: 'checkbox', 'aria-label': `The picture of scene ${p.n} is wrong`, onchange: choose(p) }),
          p.url ? el('img', { src: p.url, alt: `Scene ${p.n}` }) : el('span', { class: 'blank', textContent: `Scene ${p.n}` }),
          el('span', { class: p.hints.length ? 'warn' : '', textContent: p.hints.join(' ') || p.says }),
        ]))),
        sayNo,
      ])].filter(Boolean))];
    },
  };
  // Whether the Autopilot takes the next step of a film by itself.
  const goesOn = () => !!data?.on && !data.emergency && data.settings.mode !== 'manual';
  let unfolded = false; // whether somebody wants to see everything that waits, and not only the first thing
  const needs = part({ class: 'needs' }, (list, asking, on) => { // on: whether it goes on by itself after a yes
    if (!list.length) return null;
    const [first, ...others] = list;
    const does = (n) => {
      const look = n === first ? { class: 'primary' } : {}; // one bright button at a time
      return {
        choose: () => [button('Watch them', () => lab(n.experiment), look)],
        failed: () => [button('Try it again', act(`/jobs/${n.job}`, { what: 'go-on' }), look), button('Leave it', act(`/jobs/${n.job}`, { what: 'stop' }), { class: 'quiet' })],
        stuck: () => [button('Look at it', () => go(n.project), look)],
        judge: () => [button('Watch it', () => reportOf(n.project, true), look)],
        answer: () => (n.project ? [button('See them side by side', () => go(n.project), look)] : []),
      }[n.what]();
    };
    const asks = first.what === 'answer' && asking.find((j) => j.id === first.job);
    return [
      el('div', { class: 'need' }, asks && ASKS[asks.asks?.step] ? ASKS[asks.asks.step](asks, asks.asks, on) : [el('h3', { textContent: first.title }), el('p', { class: first.what === 'failed' ? 'warn' : '', textContent: first.text }), el('div', { class: 'row' }, does(first))]),
      ...(others.length ? [el('details', { open: unfolded, ontoggle: (e) => { unfolded = e.target.open; } }, [
        el('summary', { textContent: others.length === 1 ? 'One more thing waits for you' : `${others.length} more things wait for you` }),
        el('ul', { class: 'needs-more' }, others.slice(0, 20).map((n) => el('li', {}, [el('div', {}, [el('strong', { textContent: n.title }), hint(n.text)]), el('div', { class: 'row tight' }, does(n))]))),
      ])] : []),
    ];
  });

  // ---------- Now: the film that comes before everything else, scene by scene ----------
  const film = part({ class: 'pilot-film' }, filmCard({ make: (scene) => (data.film.next?.does === 'look' ? onFilm({ scene })() : wordsFirst(onFilm({ scene }))), film: (scene) => onFilm({ film: scene })(), join: () => wordsFirst(onFilm({ join: true })), speak: onFilm({ voice: true }), silent: (silent) => onFilm({ silent })(), voices, again: () => again(), put: (project) => wordsFirst(() => putNext(project)), open: go, only: (what) => act('/settings', { only: what })() }));

  // ---------- Now: what is being made and what comes next ----------
  const work = part({ class: 'pilot-work' }, (job, run) => {
    if (!job) return null;
    return [
      el('div', { class: 'between' }, [el('h3', { textContent: job.title }), hint(`${job.kindName}. ${WHO[job.origin] ?? ''}.`)]),
      track(job.steps, job.at),
      el('p', { role: 'status', textContent: [job.note, run?.step && run.step !== job.note ? run.step : null].filter(Boolean).join('. ') }),
      el('progress', { max: 1, 'aria-label': 'This step', ...(run?.total > 1 ? { value: run.done / run.total } : {}) }),
      el('div', { class: 'between' }, [
        hint(job.left ? `${upper(job.left)} left for the whole piece, measured on this Mac.` : run?.secondsLeft ? `${upper(run.secondsLeft)} left for this step.` : 'How long it takes is known after the first one of this kind.'),
        el('div', { class: 'row tight' }, [job.project ? button('Look at it', () => go(job.project), { class: 'quiet' }) : null, button('Pause', act(`/jobs/${job.id}`, { what: 'pause' }), { class: 'quiet' }), button('Stop it', act(`/jobs/${job.id}`, { what: 'stop' }), { class: 'quiet' })].filter(Boolean)),
      ]),
    ];
  });
  const queue = part({ class: 'queued' }, (jobs) => (jobs.length ? [
    el('h3', { textContent: 'Next' }),
    el('ul', {}, jobs.map((j, i) => el('li', {}, [
      el('div', {}, [el('strong', { textContent: j.title }), hint(j.idle ? 'The Autopilot thought this one up by itself. It waits until you start the Autopilot, or press "Go on".' : j.again ? inSentences(j.error && upper(j.error), j.note) : inSentences(...(j.note && j.state !== 'waiting' ? [`${STATE[j.state]}: ${j.note}`] : [STATE[j.state], j.note]), j.left && `${upper(j.left)} of work`))]),
      el('div', { class: 'row tight' }, [
        j.state === 'paused' || j.idle ? button('Go on', act(`/jobs/${j.id}`, { what: 'go-on' }), { class: 'quiet' }) : j.again ? button('Try it now', act(`/jobs/${j.id}`, { what: 'first' }), { class: 'quiet' }) : i > 0 ? button('First', act(`/jobs/${j.id}`, { what: 'first' }), { class: 'quiet' }) : null,
        button('Take out', act(`/jobs/${j.id}`, { what: 'stop' }), { class: 'quiet' }),
      ].filter(Boolean)),
    ]))),
  ] : null));
  // One video right now, in every mode.
  let kind = null;
  const own = el('textarea', { rows: 2, maxLength: 600, placeholder: 'Your idea, or leave it empty and the app thinks one up', 'aria-label': 'Your idea for one video' });
  let speaks = true; // the voice of the plan, when there is one
  let plays = { way: null, star: null }; // with somebody's own characters: how they are brought to life, and who plays
  const make = part({ class: 'make-one' }, (kinds, seconds, copilot, plan, now, mine, s) => [
    el('h3', { textContent: 'Make one now' }),
    el('div', { class: 'row', role: 'radiogroup', 'aria-label': 'What kind of video' }, kinds.map((k) => button(k.name, () => { kind = k.id; draw(); }, { class: 'chip', 'aria-pressed': String(k.id === now.kind) }))),
    ...(mine ? ownChoice(mine, s, now.plays, (chosen) => { plays = chosen; draw(); }, (change) => act('/settings', change)()) : []),
    own, voiceChips(plan, now.kind, now.speaks, (on) => { speaks = on; draw(); }),
    el('div', { class: 'row' }, [
      button('Make it', async () => { const idea = own.value; await act('/jobs', { mode: kind, idea, voice: plan.ready && speaks, ...(mine && now.plays) }, 'POST')(); if (failed.hidden) own.value = ''; }, { ...(now.bright && { class: 'primary' }), disabled: !!mine && ownWhy(mine, s, now.plays) }),
      hint(`${mine ? 'About ' : ''}${seconds} seconds long. ${ownWords[mine ? now.plays.way : 'ai']}${copilot ? ' On the way it asks for your OK.' : ''} ${voiceWords(plan, now.kind, now.speaks, creditsFor(seconds))}${kinds.find((k) => k.id === now.kind)?.page ? ` ${STAYS_OPEN}` : ''}`),
    ]),
  ].filter(Boolean));

  // ---------- Now: the side ----------
  const side = part({ class: 'pilot-side' }, (mac, budget, made, daily, mode, allowed, credits, busy, plugged) => [
    el('h3', { textContent: 'Today' }),
    hint(mode === 'manual' ? 'In Manual mode it makes only what you ask for.' : `${made} of at most ${many(daily, 'piece')} made.`),
    el('h3', { textContent: 'This Mac' }),
    meters([
      ...(mac.total ? [{ name: 'Memory', share: Math.min(1, mac.used / mac.total), text: `${gb(mac.used)} of ${gb(mac.total)}` }] : []),
      ...(mac.disk ? [{ name: 'Disk', share: Math.min(1, 1 - mac.free / mac.disk), text: `${gb(mac.free)} free` }] : []),
    ], { label: 'This Mac' }),
    hint([mac.pressure === 'full' ? 'The memory is full.' : mac.pressure === 'tight' ? 'The memory is nearly full.' : '', mac.plugged === false ? `On battery${mac.charge ? `, ${mac.charge}%` : ''}.` : mac.plugged ? 'Plugged in.' : '', mac.biggest ? `The most it needed lately: ${gb(mac.biggest)}.` : ''].filter(Boolean).join(' ')),
    busy || mode !== 'manual' ? hint(`While it works, this Mac stays awake by itself. Leave it ${plugged ? 'plugged in and ' : ''}open. The screen may go dark.`) : null,
    el('h3', { textContent: 'Money this month' }),
    hint(budget.most ? `${dollars(budget.dollars)} of at most ${dollars(budget.most)}.` : `${dollars(budget.dollars)}. Nothing that costs money is allowed.`),
    budget.credits ? hint(`${budget.credits.toLocaleString('en-US')} credits of your ElevenLabs plan.`) : null,
    // What it starts by itself only takes the better voice when somebody has allowed it, so it asks where that can be seen.
    ...(mode === 'manual' || !budget.voice.ready ? [] : allowed ? [hint('What it starts by itself speaks with the voices of your ElevenLabs plan, never for money.')] : [
      hint(`What it starts by itself speaks with the free voice. A voice of your ElevenLabs plan takes about ${credits} credits a video${budget.voice.left ? `. The plan has ${budget.voice.left.toLocaleString('en-US')} left` : ''}, and money is never used.`),
      button('Let it use the voices of my plan', act('/settings', { voice: true }), { class: 'text' }),
    ]),
  ].filter(Boolean));
  const forClaude = copier(async () => (await api('/api/autopilot/letter')).text);
  const log = part({ class: 'pilot-log' }, (events, only, all) => {
    const some = events.filter((e) => !only || ['warn', 'bad'].includes(e.level));
    return [
      el('div', { class: 'between' }, [el('h3', { textContent: 'What happened' }), el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: only, onchange: (e) => { problems = e.target.checked; draw(); } }), ' Only problems'])]),
      some.length ? el('ul', {}, some.slice(0, all ? 80 : 7).map((e) => el('li', { class: e.level }, [el('time', { dateTime: e.at, textContent: when(e.at) }), ' ', e.text]))) : hint(only ? 'No problems so far.' : 'Nothing yet.'),
      some.length > 7 ? button(all ? 'Show less' : 'Show more', () => { allEvents = !all; draw(); }, { class: 'text' }) : null,
      forClaude,
    ];
  });

  // ---------- Videos ----------
  const reportOf = async (project, ask = false) => { try { shown = { project, ask, ...await api(`/api/projects/${project}/inspect`) }; tab = 'videos'; draw(); body.scrollTop = 0; } catch (err) { say(err); } };
  const check = async (project, what) => { try { await api(`/api/projects/${project}/${what}`, { method: 'POST', body: {} }); shown = null; tab = 'now'; await look(); } catch (err) { say(err); } };
  function videosTab() {
    if (shown) {
      const { project, report, mend, ask } = shown;
      const say = async (what) => { shown = { project, ask, ...await api(`/api/projects/${project}/feedback`, { method: 'PUT', body: { file: report.file, ...what } }) }; videos = null; if (!ask) draw(); return shown.report.said; };
      if (ask && report) return [el('div', { class: 'row' }, [button('Back to all videos', () => { shown = null; draw(); }), button('Open the video', () => go(project))]), askFirst(shown, { say, show: () => { shown = { ...shown, ask: false }; draw(); } })];
      return [
        el('div', { class: 'row' }, [button('Back to all videos', () => { shown = null; draw(); }), button('Open the video', () => go(project)), report && mend ? button(`Repair ${many(mend, 'scene')}`, () => check(project, 'repair'), { class: 'primary' }) : null, button(report ? 'Check it again' : 'Check this video', () => check(project, 'inspect'), report ? {} : { class: 'primary' })].filter(Boolean)),
        report ? reportView(shown, { say, scenes: askScenes(api, `/api/projects/${project}`), tools: () => goTo('sight') }) : hint('Nobody has checked this video yet.'),
      ];
    }
    if (!videos) return [hint('Looking at all videos...')];
    const { videos: list, history, good, changed } = videos;
    if (!list.length) return [hint('No finished videos yet. Under "Now" you can have the first one made.')];
    return [
      history.length > 2 ? scoreHistory(history, { good, open: (h) => reportOf(h.project) }) : null,
      el('div', { class: 'pilot-videos' }, list.slice(0, most).map((v) => el('article', {}, [
        el('video', v.picture ? { src: v.url, poster: v.picture, controls: true, playsInline: true, preload: 'none' } : { src: `${v.url}#t=0.4`, controls: true, playsInline: true, preload: 'metadata' }),
        el('h4', { textContent: v.title }),
        el('div', {}, [v.band ? badge(v.percent === null ? 'Not checked enough' : `${Math.round(v.percent)} \u00b7 ${v.band.name}`, BAND[v.band.id]) : badge('Not checked yet', 'open')]),
        hint([v.modeName, when(v.at), v.liked === true ? 'You liked it' : v.liked === false ? 'You did not like it' : v.rating ? `You gave it ${v.rating} of 10` : ''].filter(Boolean).join(' \u00b7 ')),
        el('div', { class: 'row tight' }, [button(v.band ? 'Report' : 'Check it', () => (v.band ? reportOf(v.project) : check(v.project, 'inspect')), { class: 'text' }), button('Open', () => go(v.project), { class: 'text' })]),
      ]))),
      list.length > most ? button(`Show more (${list.length - most})`, () => { most += 12; draw(); }) : null,
      changed.length ? el('h3', { textContent: 'Before and after a repair' }) : null,
      ...changed.map((c) => {
        const view = (name, side) => el('figure', {}, [side.clip ? el('video', { src: side.clip, muted: true, loop: true, playsInline: true, preload: 'metadata', controls: true }) : el('img', { src: side.picture, alt: name, loading: 'lazy' }), el('figcaption', { textContent: name })]);
        const both = el('div', { class: 'versions-beside' }, [view('Before', c.before), view('After', c.after)]);
        return el('div', { class: 'changed' }, [both, el('div', {}, [
          el('h4', { textContent: `Scene ${c.n} of "${c.title}"` }), el('p', { textContent: `It had: ${c.what}.` }), c.why ? hint(c.why) : null,
          hint(c.files ? 'The video AI did not get it right in all its tries. So now it is moved from your own files, without AI.' : c.outcome === 'fixed' ? `Nothing of it was found any more after ${c.try === 1 ? 'one try' : `${c.try} tries`}.` : 'Better than before, but not right yet.'),
          c.before.clip && c.after.clip ? button('Play both together', () => together(both)) : null, button('Open this video', () => go(c.project), { class: 'text' }),
        ].filter(Boolean))]);
      }),
      ...(room ? roomNow(room) : []),
    ].filter(Boolean);
  }
  // Nothing is ever deleted by itself.
  const roomNow = ({ videos: own, lab, spare, free }) => [
    el('h3', { textContent: 'Room on this Mac' }),
    hint(`${upper(many(own.many, 'video'))} ${own.many === 1 ? 'takes' : 'take'} ${size(own.bytes)}.${lab.many ? ` ${upper(many(lab.many, 'version'))} from the AI Lab ${lab.many === 1 ? 'takes' : 'take'} up to ${size(lab.bytes)}.` : ''}${free ? ` ${gb(free)} are free.` : ''}`),
    spare.many ? el('div', { class: 'row' }, [button(`Delete ${many(spare.many, 'version')} that nobody chose`, async () => {
      if (!confirm(`Delete ${many(spare.many, 'version')} of finished experiments, up to ${size(spare.bytes)}? Your choice and the choice of the app stay, and so does what was learned from them.`)) return;
      try { room = await api('/api/autopilot/room/spare', { method: 'DELETE' }); draw(); } catch (err) { say(err); }
    }), hint('In these experiments you have chosen already.')]) : null,
  ];

  // ---------- What it learned ----------
  const move = (by) => async () => { const d = new Date(`${learned.report.day}T12:00:00`); d.setDate(d.getDate() + by); day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; try { learned.report = await api(`/api/autopilot/report?day=${day}`); draw(); } catch (err) { say(err); } };
  function learnedTab() {
    if (!learned) return [hint('Counting...')];
    const { report, advice, faults, helped, won, agreement, far, lab: tests, stories, team, judged, videos: of, sentBack, test } = learned;
    const today = report.day === new Date().toLocaleDateString('en-CA');
    const isBack = Object.values(sentBack).reduce((n, x) => n + x, 0);
    const use = (a) => async () => { try { const { report: _, ...rest } = await api('/api/autopilot/advice', { method: 'PUT', body: { mode: a.mode, change: a.change } }); learned = { ...learned, ...rest, used: [...(learned.used ?? []), `${a.mode} ${a.id}`] }; draw(); } catch (err) { say(err); } };
    return [
      el('div', { class: 'between' }, [el('h3', { textContent: today ? 'Today' : new Date(`${report.day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) }), el('div', { class: 'row tight' }, [button('Day before', move(-1), { class: 'quiet' }), button('Day after', move(1), { class: 'quiet', disabled: today })])]),
      el('ul', { class: 'plain-list' }, report.lines.map((textContent) => el('li', { textContent }))),
      el('h3', { textContent: 'What it suggests' }),
      advice.length ? el('ul', { class: 'advice' }, advice.map((a) => el('li', {}, [
        el('strong', { textContent: `${a.modeName}: ${a.text}` }), hint(`${a.because}${a.tip ? ` ${a.tip}` : ''}`),
        a.change ? (learned.used ?? []).includes(`${a.mode} ${a.id}`) ? hint('Used for every new video of this kind from now on.') : button('Use it for new videos', use(a)) : null,
      ].filter(Boolean)))) : hint('Nothing yet. It needs at least three checked videos of one kind before it can see a pattern.'),
      el('h3', { textContent: 'What goes wrong most often' }),
      faults.faults.length ? meters(faults.faults.slice(0, 8).map((f) => ({ name: f.name, share: f.n / f.of, text: `${f.n} of ${f.of}` })), { label: 'What goes wrong most often' }) : hint('Nothing yet.'),
      faults.faults.length ? hint(`Counted at the first look at ${many(faults.of, 'video')}, before anything was repaired.`) : null,
      helped.length ? el('h3', { textContent: 'What helped against it' }) : null,
      helped.length ? el('ul', { class: 'plain-list' }, helped.map((h) => el('li', { textContent: h.step === 'files' ? `${h.name}: moving your own files instead of filming with the AI helped ${h.n} of ${h.of} times.`
        : h.step === 'touch' ? `${h.name}: changing only that in the picture helped ${h.n} of ${h.of} times.` : `${h.name}: making the ${{ words: 'plan', picture: 'picture', clip: 'clip', sheet: 'picture of the character', voice: 'voice', cut: 'cut' }[h.step] ?? h.step} again helped ${h.n} of ${h.of} times.` }))) : null,
      won.length ? el('h3', { textContent: 'What won in the AI Lab' }) : null,
      won.length ? el('ul', { class: 'plain-list' }, won.slice(0, 6).map((w) => el('li', { textContent: `${w.label}: ${w.n} of ${w.of}` }))) : null,
      el('h3', { textContent: 'You and the app' }),
      el('ul', { class: 'plain-list' }, [
        `You have judged ${judged} of ${many(of, 'finished video')}.`,
        agreement.of ? `Your thumb and its points went the same way for ${agreement.same} of ${agreement.of}.` : 'It can\'t say yet how often it is right about your videos.',
        far.enough ? `You usually give ${Math.abs(far.off)} points ${far.off < 0 ? 'less' : 'more'} than it does. With that in mind it is still about ${far.usually} points off.` : null,
        tests.agreement.of ? `In the AI Lab you chose the same version ${tests.agreement.same} of ${tests.agreement.of} times.` : null,
        stories?.of ? `Of the stories that it wrote, you made the one that it had chosen ${stories.same} of ${stories.of} times.` : null,
        !test ? 'Before its opinion about a story counts, Gemma takes a test on this Mac with 27 stories that are known. That happens by itself.'
          : !test.tells ? `Gemma took a test on this Mac with ${test.bad + test.good + test.yours.of} stories, and could not tell the good ones from the dull ones. So its opinion about whole stories is not used.`
          : `Gemma took a test on this Mac with ${test.bad + test.good} stories that are known. It noticed ${test.found} of ${test.bad} dull ones, and was wrong about ${test.wrong} of ${test.good} good ones. ${test.yours.of ? `It also read ${many(test.yours.of, 'story', 'stories')} that you judged, and got ${test.yours.same} right. ` : ''}${test.counts ? 'So a new story that it would not watch to the end is written again before anything is painted.' : 'That is not good enough, so its opinion about whole stories is not used.'}${test.yours.of ? '' : ' When you say in the report of a video that its story is good or bad, that story joins the test.'}`,
        ...tests.disagreements.slice(0, 3).map((d) => `"${d.title}": you chose ${d.yours}, the app chose ${d.its}.${d.note ? ` You wrote: "${d.note}"` : ''}`),
      ].filter(Boolean).map((textContent) => el('li', { textContent }))),
      el('details', {}, [
        el('summary', { textContent: 'The team: 13 roles' }),
        hint(`They are parts of the app that share one AI model, one after the other.${isBack ? ` So far they sent work back ${many(isBack, 'time')}.` : ''}`),
        el('ul', { class: 'team' }, team.map((t) => el('li', {}, [el('strong', { textContent: t.name }), hint(`Gets ${t.gets}. Gives ${t.gives}.${t.model ? ` Asks ${t.model}.` : ''}`)]))),
      ]),
      hint('No AI model is trained here. The app counts what happened on this Mac, and plans the next video with it.'),
    ].filter(Boolean);
  }

  // ---------- Settings ----------
  const settings = part({ class: 'pilot-settings' }, (s, kinds, budget, mine) => {
    const set = (change) => act('/settings', change)();
    const number = (label, key, { min, max, after = '', about = '' }) => el('label', {}, [label, el('span', { class: 'with-unit' }, [el('input', { type: 'number', min, max, value: s[key], onchange: (e) => set({ [key]: e.target.value }) }), after]), about ? el('small', { textContent: about }) : null].filter(Boolean));
    const tick = (label, key, about = '', more = {}) => el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: s[key], onchange: (e) => set({ [key]: e.target.checked }), ...more }), el('span', {}, [label, about ? el('small', { textContent: about }) : null].filter(Boolean))]);
    const choice = (key, value, label, about = '') => el('label', { class: 'tick' }, [el('input', { type: 'radio', name: `pilot-${key}`, checked: s[key] === value, onchange: () => set({ [key]: value }) }), el('span', {}, [label, about ? el('small', { textContent: about }) : null].filter(Boolean))]);
    const hours = s.hours ?? { from: '22:00', to: '08:00' };
    const time = (key) => el('input', { type: 'time', value: hours[key], disabled: !s.hours, 'aria-label': key === 'from' ? 'From' : 'To', onchange: (e) => set({ hours: { ...hours, [key]: e.target.value } }) });
    return [
      el('div', { class: 'fields' }, [
        el('fieldset', {}, [el('legend', { textContent: 'How much' }), number('Pieces a day', 'daily', { min: 1, max: 10, about: 'Videos and experiments that it starts by itself' }), number('Longest work on one piece', 'minutes', { min: 10, max: 720, after: 'minutes' }), number('Tries after an error', 'retries', { min: 0, max: 5 })]),
        el('fieldset', {}, [el('legend', { textContent: 'When' }), tick('Only when the Mac is plugged in', 'plugged'),
          el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: !!s.hours, onchange: (e) => set({ hours: e.target.checked ? hours : null }) }), el('span', { textContent: 'Only at these hours' })]), el('div', { class: 'row' }, [time('from'), 'to', time('to')]),
          number('Always leave free on the disk', 'keepFree', { min: 5, max: 500, after: 'GB' })]),
        el('fieldset', {}, [el('legend', { textContent: 'What' }), choice('only', 'film', 'Only my Gaming Nostalgia film', 'Scene by scene. Everything else rests.'), choice('only', 'all', 'Other videos too'),
          ...(s.only === 'film' ? [] : [
            ...kinds.map((k) => el('label', { class: 'tick' }, [el('input', { type: 'checkbox', checked: s.makes.includes(k.id), onchange: (e) => set({ makes: e.target.checked ? [...s.makes, k.id] : s.makes.filter((x) => x !== k.id) }) }), el('span', {}, [k.name, k.page ? el('small', { textContent: `Needs this page open, because it draws ${k.id === 'town' ? 'the town' : 'them'}` }) : null].filter(Boolean))])),
            hint('Cinematic Gaming Nostalgia is not in this list, because there you look at the pictures yourself before anything is filmed.'),
            el('label', {}, ['A wish for all of them', el('input', { type: 'text', maxLength: 500, value: s.wish, placeholder: 'For example: animals, set in the 90s', onchange: (e) => set({ wish: e.target.value }) })]),
          ])]),
        s.only !== 'film' && (mine.players.length || s.makes.includes('scenes')) ? ownSettings(mine, s, set) : null,
        el('fieldset', {}, [el('legend', { textContent: 'Money' }), hint('Nothing is spent as long as these are off.'),
          tick('Use the voices of your ElevenLabs plan', 'voice', budget.voice.ready ? 'Only credits that your plan includes' : 'ElevenLabs is not connected yet, see "Voices"', { disabled: !budget.voice.ready && !s.voice }),
          tick('Let Claude write the stories', 'claude', budget.claude.ready ? `About ${dollars(budget.claude.each || 0.1)} each` : 'There is no key for Claude yet, see "Script writer"', { disabled: !budget.claude.ready && !s.claude }),
          s.claude ? number('At most in a month', 'dollars', { min: 0, max: 45, after: 'dollars' }) : null].filter(Boolean)),
      ]),
      el('fieldset', {}, [el('legend', { textContent: 'Tests or whole videos' }),
        tick('Allow longer videos', 'long', 'Off: every piece is a test of 8 seconds, until you like what it makes.'), s.long ? number('Length', 'seconds', { min: 8, max: 75, after: 'seconds' }) : null,
        s.only === 'film' ? null : tick('Try things out in the AI Lab by itself', 'lab', 'Only in Internal Autopilot: after a video it changes one thing in the weakest part and compares both.')].filter(Boolean)),
      hint('Everything stays on this Mac. Nothing here can post a video or connect to a channel.'),
    ];
  });

  const testing = macTest({ api, lab });
  const card = testCard(() => goTo('test'));
  const taste = tastePart(api, { open: go });
  const sight = sightPart(api, { changed: () => { shown = null; } });
  const goTo = (id) => { tab = id; shown = null; draw(); if (id === 'test') testing.look(data?.mac); if (id === 'taste') taste.load(); if (id === 'sight') sight.load(); body.scrollTop = 0; };
  const points = pointsPart({ api, changed: () => { videos = null; learned = null; } });

  // ---------- All of it ----------
  const nowTab = el('div', { class: 'pilot-now' }, [el('div', {}, [needs.node, film.node, card.node, work.node, queue.node, make.node]), el('div', {}, [side.node, log.node])]);
  const page = part({ class: 'pilot-page' }, (at) => ({ videos: videosTab, learned: learnedTab }[at]?.() ?? null));
  const body = el('div', { class: 'pilot-body' }, [failed, nowTab, page.node, taste.node, sight.node, testing.node, settings.node, points.node]);
  const roughly = (s) => (s ? long(s) : null); // so that the page is not drawn again every two seconds
  function draw() {
    if (!data) return;
    if (!data.can) { box.replaceChildren(el('div', { class: 'between' }, [el('h2', { textContent: 'Nostalgia Autopilot' }), button('Close', () => box.close(), { class: 'quiet' })]), el('p', { textContent: data.why })); return; }
    const { jobs, working, settings: s, done } = data;
    const now = jobs.find((j) => j.id === working?.id);
    modes.show(data.modes, s.mode);
    tabs.show(tab, data.needs.length);
    nowTab.hidden = tab !== 'now';
    testing.node.hidden = tab !== 'test';
    taste.node.hidden = tab !== 'taste';
    sight.node.hidden = tab !== 'sight';
    settings.node.hidden = tab !== 'settings';
    points.node.hidden = tab !== 'settings';
    page.node.hidden = !['videos', 'learned'].includes(tab);
    // One bright button at a time: what waits for an answer, then starting again after an emergency stop, then the next step of the film, then the test of
    // this Mac, then the rest.
    const asks = !!data.needs.length || (!!data.film && (!!data.film.comes || (!goesOn() && !!(data.film.next || data.film.why))));
    if (tab === 'now') film.show(data.film, s.only, { goesOn: goesOn(), bright: !data.needs.length && !data.emergency, told: data.needs[0]?.what === 'failed' ? data.needs[0].job : null });
    // As long as somebody works on their film, the test is only offered, and nothing on this page is brighter than the film.
    // It stands below what is being made right now then, and that stands above the list of the scenes, which gets longer with each of them: whoever has said yes to a
    // scene sees how far the next one is.
    if (tab === 'now') {
      card.show(data.test, !asks && !data.emergency && !data.film, !!data.film);
      const offered = data.film && !data.test?.state;
      const below = (it, { node }) => { if (it.node.previousElementSibling !== node) node.after(it.node); };
      below(card, offered ? queue : film);
      below(work, data.film && now?.project === data.film.project ? needs : offered ? film : card);
    }
    top.show({ on: data.on, emergency: data.emergency, working: !!working, waiting: data.waiting, mode: s.mode, title: now?.title, stopping: working?.stopping, testing: data.test?.state === 'running' && !data.test.waits,
      bright: tab === 'now' && !asks && (!!data.emergency || card.node.hidden) });
    if (tab === 'now') {
      needs.show(data.needs, jobs.filter((j) => j.state === 'asking').map(({ id, title, project, asks }) => ({ id, title, project, asks })), goesOn());
      work.show(now ? { ...now, left: roughly(now.left), worked: 0 } : null, working?.run ? { ...working.run, secondsLeft: roughly(working.run.secondsLeft) } : null);
      queue.show(jobs.filter((j) => ['waiting', 'paused'].includes(j.state) && !j.answered && j.id !== working?.id).map(({ id, title, state, note, idle, left, later, error, project }) => ({
        id, title, state, note, idle, left: roughly(left), ...(state === 'waiting' && later && error && { again: true, error: data.film && project === data.film.project ? null : error }), // of the film it stands in its card already
      })));
      kind ??= (data.film && data.kinds.find((k) => k.own)?.id) || data.kinds[0].id;
      const mine = data.kinds.find((k) => k.id === kind).own ? data.own : null;
      own.placeholder = mine ? OWN_IDEA[plays.way ?? s.way] : 'Your idea, or leave it empty and the app thinks one up';
      make.show(data.kinds, s.long && !(mine && (plays.way ?? s.way) !== 'ai') ? s.seconds : 8, s.mode === 'copilot', data.budget.voice, { kind, speaks, plays: { way: plays.way ?? s.way, star: plays.star }, bright: (s.mode === 'manual' || data.on) && !asks && !data.emergency && card.node.hidden }, mine, mine && { madeUp: s.madeUp });
      const round = (n) => (n ? Math.round(n / 2 ** 30) * 2 ** 30 : n);
      side.show({ ...data.mac, used: round(data.mac.used), free: round(data.mac.free), swap: 0 }, data.budget, data.made, s.daily, s.mode, s.voice, creditsFor(s.long ? s.seconds : 8), !!working, s.plugged);
      log.show(data.events, problems, allEvents);
    } else if (['test', 'taste', 'sight'].includes(tab)) return;
    else if (tab === 'settings') { settings.show(s, data.kinds, data.budget, data.own); settings.node.hidden = false; } else {
      const fresh = done.map((d) => d.id).join();
      if (fresh !== doneBefore) { doneBefore = fresh; videos = null; learned = null; room = null; }
      if (tab === 'videos' && !videos && !shown) load('/api/autopilot/videos', async (v) => { videos = v; room = await api('/api/autopilot/room'); });
      if (tab === 'learned' && !learned) load('/api/autopilot/learned', async (v) => { learned = { ...v, report: await api('/api/autopilot/report') }; });
      page.show(tab, shown, videos, learned, most);
      page.node.hidden = false;
    }
  }
  let loading = null;
  async function load(url, use) {
    if (loading === url) return;
    loading = url;
    try { await use(await api(url)); } catch (err) { say(err); } finally { loading = null; }
    draw();
  }
  const take = (now) => { data = now; draw(); };
  const look = async () => { take(await api('/api/autopilot')); if (tab === 'test') await testing.look(data.mac); if (tab === 'sight') await sight.look(); };

  box.replaceChildren(top.node, modes.node, tabs.node, body);
  if (!box.open) box.showModal();
  look().catch(say);
  const timer = setInterval(() => look().catch(say), 2000);
  box.addEventListener('close', () => clearInterval(timer), { once: true });
}
